import asyncio
import time

from sqlmodel import Session

from backend.init import engine

from agents.research.qa_agent import PaperQAAgent
from agents.research.state import PaperQAState
from agents.research.embedding import EmbeddingService


def session_factory() -> Session:
    return Session(engine)


async def main():

    print("Initializing embedding service...")
    embedding_service = EmbeddingService()

    print("Initializing QA agent...")
    agent = PaperQAAgent(
        session_factory=session_factory,
        embedding_service=embedding_service,
    )

    paper_id = int(input("Enter paper ID: "))

    while True:

        question = input("\nAsk a question: ").strip()

        if question.lower() in {"exit", "quit"}:
            break

        if not question:
            continue

        state = PaperQAState(
            request=question,
            paper_id=paper_id,
            question=question,
            top_k=5,
        )

        start = time.perf_counter()

        result = await agent.graph.ainvoke(
            state.model_dump()
        )

        elapsed = time.perf_counter() - start

        final_state = PaperQAState.model_validate(result)

        print("\n" + "=" * 70)
        print("QUESTION")
        print("=" * 70)
        print(final_state.question)

        print("\nPAPER")
        print(final_state.title)

        print("\n" + "=" * 70)
        print("ANSWER")
        print("=" * 70)
        print(final_state.answer)

        print("\n" + "=" * 70)
        print("RETRIEVED CHUNKS")
        print("=" * 70)

        for source in final_state.evidence:
            print(
                f"[{source.source_id}] "
                f"Chunk: {source.chunk_index} | "
                f"Pages: {source.page_start}-{source.page_end} | "
                f"Similarity: {source.similarity:.4f}"
            )

        print("\n" + "=" * 70)
        print("VERIFIED SOURCES")
        print("=" * 70)

        for source in final_state.verified_sources:
            print(f"\n[{source.source_id}]")
            print(f"Chunk: {source.chunk_index}")
            print(f"Pages: {source.page_start}-{source.page_end}")
            print(f"Similarity: {source.similarity:.4f}")
            print(f"Content: {source.content}")

        print("\n" + "=" * 70)
        print("EXECUTION METADATA")
        print("=" * 70)

        print(f"Citation status: {final_state.citation_status}")
        print(f"Warnings: {final_state.citation_warnings}")
        print(f"Retrieved chunks: {len(final_state.evidence)}")
        print(f"Cited sources: {len(final_state.verified_sources)}")
        print(f"Execution time: {elapsed:.2f}s")


if __name__ == "__main__":
    asyncio.run(main())