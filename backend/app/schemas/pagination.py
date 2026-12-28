from pydantic import BaseModel


class PaginationSummary(BaseModel):
    total: int
    limit: int
    offset: int
