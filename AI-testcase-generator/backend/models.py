from pydantic import BaseModel, Field
from typing import List, Optional

class JiraCredentials(BaseModel):
    url: str
    email: str
    api_token: str

class TestConnectionRequest(BaseModel):
    credentials: JiraCredentials

class FetchIssueRequest(BaseModel):
    credentials: JiraCredentials
    issue_id: str

class GenerateTestCasesRequest(BaseModel):
    credentials: JiraCredentials
    issue_id: str
    issue_data: dict
    template_name: str
    custom_template: Optional[str] = None
    llm_provider: str = "Anthropic"
    llm_api_key: Optional[str] = None

class TestCase(BaseModel):
    id: str = Field(description="Unique ID, e.g., TC_001")
    title: str
    type: str = Field(description="Positive | Negative | Edge | Boundary | Security")
    priority: str = Field(description="P0 | P1 | P2")
    preconditions: str
    steps: List[str]
    test_data: str
    expected_result: str
    linked_jira_id: str

class ExportRequest(BaseModel):
    format: str
    test_cases: List[TestCase]
