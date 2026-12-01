import hashlib
import logging
from typing import Awaitable, Callable

from sqlmodel import Session

from agents.research.state import PageText, PaperSection
from agents.research.extract_pdf import load_pdf_pages, PDFUnavailableError
from backend.research.paper.repository import PaperExtractionCacheRepository
from storage.research.models import PaperExtractionCache, utc_now

logger = logging.getLogger(__name__)


class PaperContentService:
    def __init__(
        self,
        session_factory: Callable[[], Session],
        load_pages: Callable[[str], Awaitable[list[PageText]]] = load_pdf_pages,
    ):
        self.session_factory = session_factory
        self.load_pages = load_pages

    def get_cached_pages(
        self, paper_id: int, pdf_url: str | None
    ) -> list[PageText]:
        if not pdf_url:
            return []

        signature = self._pdf_signature(pdf_url)
        with self.session_factory() as session:
            cached = PaperExtractionCacheRepository(session).get(paper_id)
            if cached is None or cached.source_signature != signature or not cached.pages:
                return []

            pages = [PageText.model_validate(page) for page in cached.pages]
            return pages if any(page.text.strip() for page in pages) else []

    def _pdf_signature(self, pdf_url: str) -> str:
        version = "pdf-extraction-v1"

        content = f"{version}:{pdf_url}"

        return hashlib.sha256(content.encode("utf-8")).hexdigest()


    def get_cached_sections(self, paper_id: int, pdf_url: str | None) -> list[PaperSection]:
        if not pdf_url:
            return []

        signature = self._pdf_signature(pdf_url)

        with self.session_factory() as session:
            repository = PaperExtractionCacheRepository(session)
            cached = repository.get(paper_id)

            if cached is None:
                return []

            if cached.source_signature != signature:
                return []

            return [
                PaperSection.model_validate(section)
                for section in cached.sections
            ]


    def save_pages(self, paper_id: int, pdf_url: str, pages: list[PageText]) -> list[PageText]:
        if not pages or not any(p.text.strip() for p in pages):
            raise PDFUnavailableError("No usable PDF content")

        signature = self._pdf_signature(pdf_url)

        serialized_pages = [
            page.model_dump(mode="json")
            for page in pages
        ]

        with self.session_factory() as session:
            repository = PaperExtractionCacheRepository(session)
            try:
                paper = repository.lock_paper(paper_id)
                if paper is None:
                    raise ValueError("Paper not found")

                if paper.pdf_url != pdf_url:
                    raise RuntimeError(
                        "PDF URL changed during extraction"
                    )

                cached = repository.get(
                    paper_id,
                    for_update=True,
                )

                if cached is None:
                    cached = PaperExtractionCache(
                        paper_id=paper_id,
                        source_signature=signature,
                    )

                elif (
                    cached.source_signature == signature
                    and cached.pages
                ):
                    existing_pages = [
                        PageText.model_validate(page)
                        for page in cached.pages
                    ]

                    if any(page.text.strip() for page in existing_pages):
                        session.commit()
                        return existing_pages

                cached.source_signature = signature
                cached.pages = serialized_pages

                # Fresh pages require freshly derived sections.
                cached.sections = []

                cached.extracted_at = utc_now()

                repository.add(cached)
                session.commit()

            except Exception:
                session.rollback()
                raise
        return pages


    def save_sections(self, paper_id: int, pdf_url: str, sections: list[PaperSection]) -> None:
        if not sections:
            return

        signature = self._pdf_signature(pdf_url)

        serialized_sections = [
            section.model_dump(mode="json")
            for section in sections
        ]

        with self.session_factory() as session:
            repository = PaperExtractionCacheRepository(session)
            try:
                paper = repository.lock_paper(paper_id)

                if paper is None:
                    raise ValueError("Paper not found")

                if paper.pdf_url != pdf_url:
                    raise RuntimeError(
                        "PDF URL changed during analysis"
                    )

                cached = repository.get(
                    paper_id,
                    for_update=True,
                )

                if cached is None:
                    cached = PaperExtractionCache(
                        paper_id=paper_id,
                        source_signature=signature,
                    )

                elif cached.source_signature != signature:
                    cached.pages = None
                    cached.extracted_at = utc_now()

                cached.source_signature = signature
                cached.sections = serialized_sections

                repository.add(cached)
                session.commit()

            except Exception:
                session.rollback()
                raise


    async def get_pdf_pages(self, paper_id: int, pdf_url: str | None) -> list[PageText]:
        if not pdf_url:
            raise PDFUnavailableError(
                "Paper does not have a PDF URL"
            )

        cached_pages = self.get_cached_pages(
            paper_id,
            pdf_url,
        )

        if cached_pages:
            logger.info(
                "PDF page cache HIT: paper %s",
                paper_id,
            )

            return cached_pages

        logger.info(
            "PDF page cache MISS: paper %s",
            paper_id,
        )

        pages = await self.load_pages(pdf_url)

        return self.save_pages(
            paper_id,
            pdf_url,
            pages,
        )


