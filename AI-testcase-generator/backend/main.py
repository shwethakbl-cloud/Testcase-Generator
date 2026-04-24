import os
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv

from models import TestConnectionRequest, FetchIssueRequest, GenerateTestCasesRequest, TestCase, ExportRequest
from jira_service import test_connection, fetch_issue
from llm_service import generate_test_cases

load_dotenv()

app = FastAPI(title="Jira TestCase Generator API")

# Configure CORS for frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # In production, specify the frontend URL
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.post("/api/jira/test-connection")
async def api_test_connection(request: TestConnectionRequest):
    success = test_connection(request.credentials)
    return {"status": "success" if success else "error"}

@app.post("/api/jira/fetch-issue")
async def api_fetch_issue(request: FetchIssueRequest):
    issue_data = fetch_issue(request.credentials, request.issue_id)
    return {"status": "success", "data": issue_data}

@app.post("/api/testcases/generate", response_model=list[TestCase])
async def api_generate_testcases(request: GenerateTestCasesRequest):
    test_cases = generate_test_cases(
        issue_data=request.issue_data,
        template_name=request.template_name,
        custom_template=request.custom_template,
        llm_provider=request.llm_provider,
        llm_api_key=request.llm_api_key
    )
    return test_cases

from fastapi.responses import PlainTextResponse
import io
import csv

@app.post("/api/testcases/export")
async def api_export_testcases(request: ExportRequest):
    if request.format == "csv":
        output = io.StringIO()
        writer = csv.writer(output)
        writer.writerow(["ID", "Title", "Type", "Priority", "Preconditions", "Steps", "Test Data", "Expected Result", "Linked Jira ID"])
        for tc in request.test_cases:
            writer.writerow([
                tc.id, tc.title, tc.type, tc.priority, tc.preconditions,
                "\n".join(tc.steps), tc.test_data, tc.expected_result, tc.linked_jira_id
            ])
        return PlainTextResponse(content=output.getvalue(), media_type="text/csv")
    elif request.format == "md":
        md_content = ""
        for tc in request.test_cases:
            md_content += f"## {tc.id}: {tc.title}\n"
            md_content += f"- **Type**: {tc.type}\n"
            md_content += f"- **Priority**: {tc.priority}\n"
            md_content += f"- **Linked Jira ID**: {tc.linked_jira_id}\n\n"
            md_content += f"### Preconditions\n{tc.preconditions}\n\n"
            md_content += f"### Steps\n"
            for i, step in enumerate(tc.steps):
                md_content += f"{i + 1}. {step}\n"
            md_content += f"\n### Test Data\n{tc.test_data}\n\n"
            md_content += f"### Expected Result\n{tc.expected_result}\n\n---\n\n"
        return PlainTextResponse(content=md_content, media_type="text/markdown")
    else:
        raise HTTPException(status_code=400, detail="Invalid format")

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
