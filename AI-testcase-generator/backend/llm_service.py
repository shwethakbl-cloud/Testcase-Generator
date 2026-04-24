import os
import json
from anthropic import Anthropic
from fastapi import HTTPException
from models import TestCase
from pydantic import ValidationError

from groq import Groq

def generate_test_cases(issue_data: dict, template_name: str, custom_template: str = None, llm_provider: str = "Anthropic", llm_api_key: str = None) -> list[TestCase]:
    system_prompt = f"""You are a professional QA engineer. Your task is to generate test cases based on a provided Jira User Story.
You must output ONLY a JSON array of test cases. No markdown wrapping around the JSON, just the raw JSON array.
You must generate a minimum of 5 test cases.

Here is the JSON schema for EACH test case:
{{
 "id": "TC_001",
 "title": "string",
 "type": "Positive | Negative | Edge | Boundary | Security",
 "priority": "P0 | P1 | P2",
 "preconditions": "string",
 "steps": ["step 1", "step 2"],
 "test_data": "string",
 "expected_result": "string",
 "linked_jira_id": "{issue_data['id']}"
}}

Template instructions:
{custom_template if custom_template else f"Use the {template_name} template. Cover positive, negative, and edge cases."}
"""

    user_message = f"""Jira User Story:
Title: {issue_data.get('summary')}
Type: {issue_data.get('issue_type')}
Priority: {issue_data.get('priority')}
Components: {', '.join(issue_data.get('components', []))}
Description: {issue_data.get('description')}
Acceptance Criteria: {issue_data.get('acceptance_criteria')}

Generate at least 5 test cases for this story."""

    max_retries = 3
    for attempt in range(max_retries):
        try:
            response_text = ""
            if llm_provider == "Groq":
                api_key = llm_api_key or os.getenv("GROQ_API_KEY")
                if not api_key:
                    raise HTTPException(status_code=500, detail="Groq API key not provided or configured")
                
                client = Groq(api_key=api_key)
                response = client.chat.completions.create(
                    model="llama-3.3-70b-versatile",
                    messages=[
                        {"role": "system", "content": system_prompt},
                        {"role": "user", "content": user_message}
                    ]
                )
                response_text = response.choices[0].message.content
            else:
                api_key = llm_api_key or os.getenv("ANTHROPIC_API_KEY")
                if not api_key:
                    raise HTTPException(status_code=500, detail="Anthropic API key not provided or configured")
                
                client = Anthropic(api_key=api_key)
                response = client.messages.create(
                    model="claude-3-5-sonnet-20241022",
                    max_tokens=4000,
                    system=system_prompt,
                    messages=[
                        {"role": "user", "content": user_message}
                    ]
                )
                response_text = response.content[0].text
            
            # Clean up possible markdown wrappers
            if "```json" in response_text:
                response_text = response_text.split("```json")[1].split("```")[0]
            elif "```" in response_text:
                response_text = response_text.split("```")[1].split("```")[0]
                
            test_cases_data = json.loads(response_text.strip())
            
            if len(test_cases_data) < 5:
                if attempt < max_retries - 1:
                    continue
                else:
                    raise HTTPException(status_code=500, detail=f"LLM failed to generate at least 5 test cases after retries. Got {len(test_cases_data)}")
                
            # Validate with pydantic
            test_cases = [TestCase(**tc) for tc in test_cases_data]
            return test_cases
            
        except json.JSONDecodeError as e:
            if attempt < max_retries - 1:
                continue
            raise HTTPException(status_code=500, detail=f"LLM returned invalid JSON: {str(e)}\nResponse was: {response_text}")
        except ValidationError as e:
            if attempt < max_retries - 1:
                continue
            raise HTTPException(status_code=500, detail=f"LLM returned JSON that doesn't match schema: {str(e)}")
        except HTTPException:
            raise
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"LLM generation failed: {str(e)}")
