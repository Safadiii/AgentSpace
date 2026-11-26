import asyncio

from sqlmodel import Session

from backend.init import engine
from agents.research.embedding import EmbeddingService
from backend.research.paper.services import IndexingService


async def main():

    embedding_service = EmbeddingService()

    with Session(engine) as session:

        service = IndexingService(
            session=session,
            embedding_service=embedding_service,
        )

        result = await service.index_paper(
            paper_id=1,
            force=True,
        )

        print(result)


if __name__ == "__main__":
    asyncio.run(main())