import asyncio
import logging

from fastapi import HTTPException
from sqlmodel import Session
from typing import Callable
from threading import Lock

from agents.research.qa_agent import PaperQAAgent
from agents.research.state import PaperQAState
from agents.research.embedding import EmbeddingService

from backend.research.schemas import (
    PaperQAResponse,
    PaperQAEvidence,
)

from backend.research.paper.repository import PaperRepository
from backend.research.paper.services import session_factory

logger = logging.getLogger(__name__)

class PaperQAServices:
    def __init__(self, agent:PaperQAAgent, session_factory: Callable[[], Session]):
        self.agent = agent
        self.session_factory = session_factory
        self.execution_lock = asyncio.Lock()

    def _paper_exists(self, paper_id: int) -> bool:
        with self.session_factory() as session:
            repository = PaperRepository(session)
            return repository.get_by_id(paper_id) is not None

    async def ask_paper(self, paper_id: int, question: str, top_k: int = 5) -> PaperQAResponse:
        exists = await asyncio.to_thread(
            self._paper_exists,
            paper_id
        )

        if not exists:
            raise HTTPException(status_code=404, detail="Paper Not found")
        state = PaperQAState(request=question,
                             paper_id=paper_id,
                             question=question,
                             top_k=top_k)

        async with self.execution_lock:
            result = await self.agent.run(state)


        if not result.answer or not result.answer.strip():
            raise HTTPException(status_code=502, detail="AI returned an empty string")

        sources = [
            PaperQAEvidence.model_validate(source.model_dump())
            for source in result.verified_sources
        ]

        return PaperQAResponse(
            paper_id=result.paper_id,
            title=result.title,
            question=result.question,
            answer=result.answer,
            content_source=result.content_source,
            verified_sources=sources,
            citation_status=result.citation_status,
            citation_warnings=result.citation_warnings,
        )

_qa_service: PaperQAServices | None = None
_initialization_lock = Lock()

#Singleton
def get_qa_service() -> PaperQAServices:

    global _qa_service

    with _initialization_lock:

        if _qa_service is None:
            logger.info("Initializing Paper QA service")

            embedding_service = EmbeddingService()

            agent = PaperQAAgent(
                session_factory=session_factory,
                embedding_service=embedding_service,
            )

            _qa_service = PaperQAServices(
                agent=agent,
                session_factory=session_factory,
            )

            logger.info("Paper QA service initialized")

        return _qa_service