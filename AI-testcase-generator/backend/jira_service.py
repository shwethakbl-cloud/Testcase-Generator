from atlassian import Jira
from fastapi import HTTPException
from models import JiraCredentials

def get_jira_client(credentials: JiraCredentials) -> Jira:
    try:
        return Jira(
            url=credentials.url,
            username=credentials.email,
            password=credentials.api_token,
            cloud=True
        )
    except Exception as e:
        raise HTTPException(status_code=401, detail=f"Failed to initialize Jira client: {str(e)}")

def test_connection(credentials: JiraCredentials) -> bool:
    jira = get_jira_client(credentials)
    try:
        # Just getting the current user to verify credentials
        jira.myself()
        return True
    except Exception as e:
        import traceback
        traceback.print_exc()
        print("ERROR WITH", credentials.url, credentials.email)
        raise HTTPException(status_code=401, detail=f"Authentication failed: {str(e)}")

def fetch_issue(credentials: JiraCredentials, issue_id: str) -> dict:
    jira = get_jira_client(credentials)
    try:
        issue = jira.issue(issue_id)
        if not issue:
            raise HTTPException(status_code=404, detail="Issue not found")
        
        fields = issue.get('fields', {})
        
        # Parse fields
        summary = fields.get('summary', '')
        description = fields.get('description', '')
        
        # In newer Jira, description can be an Atlassian Document Format (ADF) dict. We should handle it if necessary.
        if isinstance(description, dict):
            # Very basic extraction for ADF, real implementation needs full parsing
            description = str(description)

        issue_type = fields.get('issuetype', {}).get('name', '')
        priority = fields.get('priority', {}).get('name', '')
        components = [c.get('name', '') for c in fields.get('components', [])]
        
        return {
            "id": issue_id,
            "summary": summary,
            "description": description,
            "issue_type": issue_type,
            "priority": priority,
            "components": components,
            "acceptance_criteria": fields.get('customfield_10016', '') # AC is usually a custom field, often 10016 or similar
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to fetch issue: {str(e)}")
