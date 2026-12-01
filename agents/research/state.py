from pydantic import Field, BaseModel, model_validator, field_validator
from typing import Literal, Any
from backend.research.schemas import PaperCreate
from core.models import AgentState
from typing_extensions import Self

class Paper(BaseModel):
    """ Each research paper instance modelled """
    id: str
    title: str
    year: int | None = None
    authors: list[str] = Field(default_factory=list)
    citations: int = 0
    doi: str | None = None
    url: str
    pdf_url: str | None = None
    source: str | None = None
    abstract: str | None = None

class ResearchState(AgentState):
    search_query: str = ""

    from_year: int | None = Field(
        default=None, le=2028, ge=1900
    )

    limit: int = Field(
        default=10, le=50, ge=1
    )

    papers: list[PaperCreate] = Field(default_factory=list)


Analysis_Task = Literal["summary", "notes", "credibility"]

class PaperSection(BaseModel):
    heading: str
    text: str
    page_start: int | None = None
    page_end: int | None = None

class PaperSummary(BaseModel):
    overview: str = Field(
        description="Concise overview of the paper and its main contribution"
    )

    research_question: str | None = Field(
        default=None,
        description="The main research problem or objective"
    )

    methodology: str | None = Field(
        default=None,
        description="Methods, techniques, and experimental approach used"
    )

    key_findings: list[str] = Field(
        default_factory=list,
        description="Important findings supported by the paper"
    )

    limitations: list[str] = Field(
        default_factory=list,
        description="Limitations of the research or methodology"
    )

    conclusions: list[str] = Field(
        default_factory=list,
        description="Main conclusions and contributions"
    )

class PaperAnalysisState(AgentState):
    paper_id: int
    requested_tasks: list[Analysis_Task] = Field(default_factory=lambda: ["summary"])
    request: str = ""

    title: str | None = None
    abstract: str | None = None
    pdf_url: str | None = None
    metadata: dict[str, Any] = Field(default_factory=dict)

    pages: list[dict[str, Any]] = Field(default_factory=list)
    extraction_ok: bool = False
    content_source: Literal["pdf", "abstract"] | None = None

    sections: list[PaperSection] = Field(default_factory=list)
    archive_context: list[PaperSection] = Field(default_factory=list)
    active_context: list[PaperSection] = Field(default_factory=list)

    completed_tasks: list[Analysis_Task] = Field(default_factory=list)

    summary: str | None = None
    notes: list[str] = Field(default_factory=list)
    credibility: dict[str, Any] | None = None
    evidence_candidates: list[PaperEvidence] = Field(default_factory=list)

class PaperEvidence(BaseModel):
    source_id: str
    section_index: int
    heading: str
    excerpt: str

    page_start: int | None = None
    page_end: int | None = None

class PageText(BaseModel):
    page_number: int = Field(ge=1)
    text: str = ""


class PaperChunk(BaseModel):
    paper_id: int = Field(ge=1)
    chunk_index: int = Field(ge=0)
    content: str
    page_start: int = Field(ge=1)
    page_end: int = Field(ge=1)

    @field_validator('content', mode='after')
    @classmethod
    def chunk_not_empty(cls, content: str) -> str:
        if len(content.strip()) == 0:
            raise ValueError("Content of this chunk is empty")
        return content

    @model_validator(mode='after')
    def check_page_numbers(self) -> Self:
        if self.page_start > self.page_end:
            raise ValueError("Page Start Cannot be greater than page end")
        return self


class RetrievedEvidence(BaseModel):
    paper_id: int = Field(ge=1)
    source_id: str = Field(pattern=r"^S[1-9]\d*$")
    content: str = Field(min_length=1)

    chunk_index: int | None = Field(default=None, ge=0)
    page_start: int | None = Field(default=None, ge=1)
    page_end: int | None = Field(default=None, ge=1)

    similarity: float | None = Field(
        default=None,
        ge=-1.0,
        le=1.0,
        allow_inf_nan=False,
    )

    @model_validator(mode="after")
    def validate_page_range(self) -> Self:
        if (self.page_start is None) != (self.page_end is None):
            raise ValueError("Both page numbers must be provided")

        if (
            self.page_start is not None
            and self.page_end is not None
            and self.page_start > self.page_end
        ):
            raise ValueError("Invalid page range")

        return self

CitationStatus = Literal["unverified", "insufficient_evidence", "source_matched"]

class PaperQAState(AgentState):
    paper_id: int = Field(ge=1)
    question: str = Field(min_length=1, max_length=4000)
    top_k: int = Field(ge=1, default=5, le=20)

    title: str | None = None
    pdf_url: str | None = None
    abstract: str | None = None
    content_source: Literal["pdf", "abstract"] | None = None

    retrieved_chunks: list[tuple[PaperChunk, float]] = Field(default_factory=list)
    evidence: list[RetrievedEvidence] = Field(default_factory=list)
    answer: str | None = None
    verified_sources: list[RetrievedEvidence] = Field(default_factory=list)
    citation_status: CitationStatus = "unverified"
    citation_warnings: list[str] = Field(default_factory=list)

    @field_validator("question", mode="before")
    @classmethod
    def validate_question(cls, question: str) -> str:
        if isinstance(question, str):
            question = question.strip()

            if not question:
                raise ValueError("Question cannot be empty")
        return question
