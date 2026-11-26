import asyncio

from sqlmodel import Session
from backend.init import engine

from agents.research.embedding import EmbeddingService
from backend.research.paper.services import PaperRetrievalServices


async def main():

    embedding_service = EmbeddingService()

    with Session(engine) as session:

        service = PaperRetrievalServices(
            session=session,
            embedding_service=embedding_service,
        )

        question = input("Ask a question about the paper: ")

        results = await service.retrieve_paper_chunks(
            paper_id=1,
            question=question,
            top_k=5,
        )

        print(f"\nQuestion: {question}")
        print(f"Retrieved {len(results)} chunks")

        for rank, (chunk, score) in enumerate(
            results,
            start=1,
        ):
            print("\n" + "=" * 60)

            print(f"Rank: {rank}")
            print(f"Chunk Index: {chunk.chunk_index}")
            print(f"Similarity: {score:.4f}")
            print(f"Pages: {chunk.page_start}-{chunk.page_end}")

            print("\nContent:")
            print(chunk.content)


if __name__ == "__main__":
    asyncio.run(main())