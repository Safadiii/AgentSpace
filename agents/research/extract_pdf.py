import asyncio
import ipaddress
import socket

import httpx
import pymupdf
import pymupdf4llm

from urllib.parse import urljoin, urlsplit
from agents.research.state import PageText


MAX_PDF_BYTES = 15 * 1024 * 1024
MAX_REDIRECTS = 2

class PDFUnavailableError(RuntimeError):
    pass


async def validate_pdf_url(url: str) -> None:
    parsed = urlsplit(url)

    if parsed.scheme not in ("http", "https"):
        raise ValueError("Unsupported PDF URL scheme")

    if not parsed.hostname or parsed.username or parsed.password:
        raise ValueError("Invalid PDF URL")

    hostname = parsed.hostname.rstrip(".").lower()

    if hostname == "localhost" or hostname.endswith(".localhost"):
        raise ValueError("Local PDF URLs are not allowed")

    addresses = await asyncio.get_running_loop().getaddrinfo(
        hostname,
        parsed.port or (443 if parsed.scheme == "https" else 80),
        type=socket.SOCK_STREAM,
    )

    if not addresses or any(
        not ipaddress.ip_address(address[4][0]).is_global
        for address in addresses
    ):
        raise ValueError("PDF URL resolves to a non-public address")


def extract_pages(pdf_bytes: bytes) -> list[PageText]:
    pages: list[PageText] = []

    with pymupdf.open(
        stream=pdf_bytes,
        filetype="pdf",
    ) as document:

        if document.needs_pass:
            raise ValueError("PDF requires a password")

        chunks = pymupdf4llm.to_markdown(
            document,
            page_chunks=True,
        )

        for index, chunk in enumerate(chunks):
            pages.append(
                PageText(
                    page_number=index + 1,
                    text=chunk["text"].strip(),
                )
            )

    return pages


async def _load_pdf_pages(pdf_url: str) -> list[PageText]:

    if not pdf_url:
        raise ValueError("No PDF URL provided")

    url = pdf_url
    pdf_bytes = None

    async with httpx.AsyncClient(
        timeout=httpx.Timeout(20.0, connect=10.0),
        follow_redirects=False,
        trust_env=False,
    ) as client:

        for _ in range(MAX_REDIRECTS + 1):

            await validate_pdf_url(url)

            async with client.stream("GET", url) as response:

                if response.is_redirect:
                    location = response.headers.get("location")

                    if not location:
                        raise ValueError("Redirect has no location")

                    url = urljoin(str(response.url), location)
                    continue

                response.raise_for_status()

                content = bytearray()

                async for chunk in response.aiter_bytes():
                    content.extend(chunk)

                    if len(content) > MAX_PDF_BYTES:
                        raise ValueError("PDF exceeds size limit")

                pdf_bytes = bytes(content)
                break

    if pdf_bytes is None:
        raise ValueError("Too many PDF redirects")

    if b"%PDF-" not in pdf_bytes[:1024]:
        raise ValueError("Downloaded content is not a PDF")

    pages = await asyncio.to_thread(
        extract_pages,
        pdf_bytes,
    )

    if not any(page.text.strip() for page in pages):
        raise ValueError("PDF contains no extractable text")

    return pages


async def load_pdf_pages(pdf_url: str | None) -> list[PageText]:
    if not pdf_url:
        raise PDFUnavailableError("Paper has no PDF URL")

    try:
        return await _load_pdf_pages(pdf_url)

    except httpx.HTTPStatusError as exc:
        raise PDFUnavailableError(f"PDF source returned HTTP "
            f"{exc.response.status_code}"
        ) from exc

    except (ValueError, OSError, pymupdf.FileDataError) as exc:
        raise PDFUnavailableError(f"Unable to obtain usable PDF Content: {exc}") from exc