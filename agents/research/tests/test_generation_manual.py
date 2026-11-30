import asyncio

from agents.research.qa_agent import PaperQAAgent
from agents.research.state import PaperQAState, RetrievedEvidence
from agents.research.embedding import EmbeddingService

from backend.init import engine
from sqlmodel import Session


async def main():
    agent = PaperQAAgent(
        session_factory=lambda: Session(engine),
        embedding_service=EmbeddingService(),
    )
    question = "What answer accuracy did it reach?"

    state = PaperQAState(
        request=question,
        paper_id=1,
        question="What answer accuracy did the framework achieve?",
        title="Audit-Safe Agentic RAG",
        evidence=[
            RetrievedEvidence(
                source_id="S1",
                paper_id=1,
                chunk_index=5,
                content=(
                    "The Audit-Safe Agentic RAG achieved "
                    "91.2% answer accuracy and a hallucination "
                    "rate of 1.9%."
                ),
                page_start=1,
                page_end=1,
                similarity=0.6867,
            ),
            RetrievedEvidence(
                source_id="S2",
                paper_id=1,
                chunk_index=34,
                content=(
                    "The baseline LLM achieved 61.3% accuracy, "
                    "while standard agentic RAG achieved 82.4%."
                ),
                page_start=6,
                page_end=6,
                similarity=0.6536,
            ),
        ],
    )

    result = await agent.generate_answer(state)

    print("Question:", state.question)
    print("Answer:", result["answer"])


if __name__ == "__main__":
    asyncio.run(main())