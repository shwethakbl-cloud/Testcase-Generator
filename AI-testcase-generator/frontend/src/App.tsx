import { useState } from 'react';
import axios from 'axios';
import { Settings, Play, Download, Copy, CheckCircle2, XCircle, Loader2 } from 'lucide-react';

const API_URL = "http://localhost:8000/api";

type TestCase = {
  id: string;
  title: string;
  type: string;
  priority: string;
  preconditions: string;
  steps: string[];
  test_data: string;
  expected_result: string;
  linked_jira_id: string;
};

type IssueContext = {
  id: string;
  summary: string;
  description: string;
  issue_type: string;
  priority: string;
  components: string[];
  acceptance_criteria: string;
};

function App() {
  const [credentials, setCredentials] = useState({ url: '', email: '', api_token: '' });
  const [connectionStatus, setConnectionStatus] = useState<'idle' | 'testing' | 'success' | 'error'>('idle');
  
  const [issueId, setIssueId] = useState('');
  const [templateName, setTemplateName] = useState('Functional');
  const [customTemplate, setCustomTemplate] = useState('');
  
  const [llmSettings, setLlmSettings] = useState({ provider: 'Anthropic', apiKey: '' });
  const [isFetchingIssue, setIsFetchingIssue] = useState(false);
  
  const [issueContext, setIssueContext] = useState<IssueContext | null>(null);
  const [testCases, setTestCases] = useState<TestCase[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const testConnection = async () => {
    setConnectionStatus('testing');
    setErrorMsg('');
    try {
      await axios.post(`${API_URL}/jira/test-connection`, { credentials });
      setConnectionStatus('success');
    } catch (error: any) {
      setConnectionStatus('error');
      setErrorMsg(error.response?.data?.detail || error.message || "Connection Failed");
    }
  };

  const fetchIssue = async () => {
    if (!issueId || !credentials.url || !credentials.email || !credentials.api_token) {
      setErrorMsg("Please fill in Jira credentials and Issue ID");
      return;
    }
    setIsFetchingIssue(true);
    setErrorMsg('');
    try {
      const issueRes = await axios.post(`${API_URL}/jira/fetch-issue`, { credentials, issue_id: issueId });
      setIssueContext(issueRes.data.data);
    } catch (error: any) {
      setErrorMsg(error.response?.data?.detail || error.message || "Failed to fetch issue.");
    } finally {
      setIsFetchingIssue(false);
    }
  };

  const handleGenerate = async () => {
    if (!issueId || !credentials.url || !credentials.email || !credentials.api_token) {
      setErrorMsg("Please fill in Jira credentials and Issue ID");
      return;
    }
    
    setIsGenerating(true);
    setErrorMsg('');
    setTestCases([]);
    
    try {
      let currentIssueData = issueContext;
      // 1. Fetch Issue Context if not already fetched for THIS id
      if (!currentIssueData || currentIssueData.id.toUpperCase() !== issueId.toUpperCase()) {
        const issueRes = await axios.post(`${API_URL}/jira/fetch-issue`, { credentials, issue_id: issueId });
        currentIssueData = issueRes.data.data;
        setIssueContext(currentIssueData);
      }
      
      // 2. Generate Test Cases
      const tcRes = await axios.post(`${API_URL}/testcases/generate`, {
        credentials,
        issue_id: issueId,
        issue_data: currentIssueData,
        template_name: templateName,
        custom_template: customTemplate || undefined,
        llm_provider: llmSettings.provider,
        llm_api_key: llmSettings.apiKey || undefined
      });
      
      setTestCases(tcRes.data);
    } catch (error: any) {
      setErrorMsg(error.response?.data?.detail || "An error occurred during generation.");
    } finally {
      setIsGenerating(false);
    }
  };

  const copyToClipboard = () => {
    if (testCases.length === 0) return;
    const header = "ID\tTitle\tType\tPriority\tPreconditions\tSteps\tTest Data\tExpected Result\tLinked Jira ID";
    const rows = testCases.map(tc => 
      `${tc.id}\t${tc.title}\t${tc.type}\t${tc.priority}\t${tc.preconditions.replace(/\n/g, ' ')}\t${tc.steps.join(' | ')}\t${tc.test_data.replace(/\n/g, ' ')}\t${tc.expected_result.replace(/\n/g, ' ')}\t${tc.linked_jira_id}`
    );
    navigator.clipboard.writeText([header, ...rows].join('\n'));
    alert('Copied as TSV!');
  };

  const exportCSV = () => {
    if (testCases.length === 0) return;
    const header = "ID,Title,Type,Priority,Preconditions,Steps,Test Data,Expected Result,Linked Jira ID";
    const escapeCsv = (str: string) => `"${str.replace(/"/g, '""')}"`;
    const rows = testCases.map(tc => 
      [
        tc.id,
        tc.title,
        tc.type,
        tc.priority,
        tc.preconditions,
        tc.steps.join('\n'),
        tc.test_data,
        tc.expected_result,
        tc.linked_jira_id
      ].map(escapeCsv).join(',')
    );
    const csvContent = "data:text/csv;charset=utf-8," + [header, ...rows].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `testcases_${issueId}.csv`);
    document.body.appendChild(link);
    link.click();
  };

  const exportMarkdown = () => {
    if (testCases.length === 0) return;
    
    let mdContent = `# Test Cases for ${issueId}\n\n`;
    
    testCases.forEach(tc => {
      mdContent += `## ${tc.id}: ${tc.title}\n`;
      mdContent += `- **Type**: ${tc.type}\n`;
      mdContent += `- **Priority**: ${tc.priority}\n`;
      mdContent += `- **Linked Jira ID**: ${tc.linked_jira_id}\n\n`;
      mdContent += `### Preconditions\n${tc.preconditions}\n\n`;
      mdContent += `### Steps\n`;
      tc.steps.forEach((step, idx) => {
        mdContent += `${idx + 1}. ${step}\n`;
      });
      mdContent += `\n### Test Data\n${tc.test_data}\n\n`;
      mdContent += `### Expected Result\n${tc.expected_result}\n\n`;
      mdContent += `---\n\n`;
    });

    const blob = new Blob([mdContent], { type: 'text/markdown;charset=utf-8;' });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute("download", `testcases_${issueId}.md`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleTestCaseChange = (index: number, field: keyof TestCase, value: any) => {
    const updated = [...testCases];
    if (field === 'steps') {
      updated[index][field] = typeof value === 'string' ? value.split('\n') : value;
    } else {
      updated[index] = { ...updated[index], [field]: value };
    }
    setTestCases(updated);
  };

  return (
    <div className="min-h-screen bg-slate-50 p-8 font-sans">
      <div className="max-w-7xl mx-auto space-y-6">
        
        <header className="flex justify-between items-center mb-8">
          <div>
            <h1 className="text-3xl font-bold text-slate-900 tracking-tight">Jira Test Case Generator</h1>
            <p className="text-slate-500 mt-1">AI-powered test case generation directly from your user stories.</p>
          </div>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          
          {/* Left Column: Config & Input */}
          <div className="space-y-6">
            
            {/* Connection Panel */}
            <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
              <div className="flex items-center gap-2 mb-4">
                <Settings className="w-5 h-5 text-slate-500" />
                <h2 className="text-lg font-semibold text-slate-800">Jira Connection</h2>
              </div>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Base URL</label>
                  <input type="text" placeholder="https://your-domain.atlassian.net" 
                    className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                    value={credentials.url} onChange={(e) => setCredentials({...credentials, url: e.target.value})} />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Email</label>
                  <input type="email" placeholder="you@company.com" 
                    className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                    value={credentials.email} onChange={(e) => setCredentials({...credentials, email: e.target.value})} />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">API Token</label>
                  <input type="password" placeholder="••••••••••••" 
                    className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                    value={credentials.api_token} onChange={(e) => setCredentials({...credentials, api_token: e.target.value})} />
                </div>
                <button onClick={testConnection}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-medium transition-colors">
                  {connectionStatus === 'testing' ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                  Test Connection
                </button>
                {connectionStatus === 'success' && <p className="text-green-600 text-sm flex items-center gap-1"><CheckCircle2 className="w-4 h-4"/> Connection Successful</p>}
                {connectionStatus === 'error' && (
                  <div className="text-red-600 text-sm flex flex-col gap-1">
                    <div className="flex items-center gap-1"><XCircle className="w-4 h-4"/> Connection Failed</div>
                    <div className="text-xs mt-1 bg-red-50 p-2 rounded text-red-800 break-words">{errorMsg}</div>
                  </div>
                )}
              </div>
            </div>

            {/* Input Panel */}
            <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
              <h2 className="text-lg font-semibold text-slate-800 mb-4">Generation Settings</h2>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">LLM Provider</label>
                  <select 
                    className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                    value={llmSettings.provider} onChange={(e) => setLlmSettings({...llmSettings, provider: e.target.value})}>
                    <option>Anthropic</option>
                    <option>Groq</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">LLM API Key (Optional if in .env)</label>
                  <input type="password" placeholder={`sk-...`}
                    className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                    value={llmSettings.apiKey} onChange={(e) => setLlmSettings({...llmSettings, apiKey: e.target.value})} />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Jira Issue ID</label>
                  <div className="flex gap-2">
                    <input type="text" placeholder="PROJ-123" 
                      className="flex-1 px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none uppercase"
                      value={issueId} onChange={(e) => setIssueId(e.target.value)} />
                    <button onClick={fetchIssue} disabled={isFetchingIssue} className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-medium transition-colors border border-slate-200 flex items-center justify-center min-w-[80px]">
                      {isFetchingIssue ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Fetch'}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Template</label>
                  <select 
                    className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                    value={templateName} onChange={(e) => setTemplateName(e.target.value)}>
                    <option>Functional</option>
                    <option>Regression</option>
                    <option>Smoke</option>
                    <option>Edge</option>
                    <option>Security</option>
                    <option>Custom</option>
                  </select>
                </div>
                {templateName === 'Custom' && (
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Custom Instructions</label>
                    <textarea placeholder="Specific coverage areas or focus..." 
                      className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none h-24"
                      value={customTemplate} onChange={(e) => setCustomTemplate(e.target.value)}></textarea>
                  </div>
                )}
                
                {errorMsg && (
                  <div className="p-3 bg-red-50 text-red-700 rounded-lg text-sm border border-red-200">
                    {errorMsg}
                  </div>
                )}

                <button onClick={handleGenerate} disabled={isGenerating}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white rounded-lg font-medium transition-colors">
                  {isGenerating ? <Loader2 className="w-5 h-5 animate-spin" /> : <Play className="w-5 h-5" />}
                  Generate Test Cases
                </button>
              </div>
            </div>
            
          </div>

          {/* Right Column: Context & Output */}
          <div className="lg:col-span-2 space-y-6">
            
            {/* Context Card */}
            {issueContext && (
              <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
                <h2 className="text-sm font-semibold text-slate-500 uppercase tracking-wider mb-2">Parsed Issue Context</h2>
                <h3 className="text-xl font-bold text-slate-900 mb-2">{issueContext.id}: {issueContext.summary}</h3>
                <div className="flex gap-2 mb-4">
                  <span className="px-2 py-1 bg-blue-100 text-blue-800 rounded text-xs font-medium">{issueContext.issue_type}</span>
                  <span className="px-2 py-1 bg-red-100 text-red-800 rounded text-xs font-medium">{issueContext.priority}</span>
                </div>
                <div className="space-y-4">
                  <div>
                    <h4 className="text-sm font-medium text-slate-700">Description</h4>
                    <p className="text-sm text-slate-600 mt-1 line-clamp-3">{issueContext.description || "No description provided."}</p>
                  </div>
                  <div>
                    <h4 className="text-sm font-medium text-slate-700">Acceptance Criteria</h4>
                    <p className="text-sm text-slate-600 mt-1 line-clamp-3">{issueContext.acceptance_criteria || "No acceptance criteria provided."}</p>
                  </div>
                </div>
              </div>
            )}

            {/* Output Panel */}
            <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm min-h-[400px] flex flex-col">
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-lg font-semibold text-slate-800">Generated Test Cases</h2>
                <div className="flex gap-2">
                  <button onClick={copyToClipboard} disabled={testCases.length === 0}
                    className="flex items-center gap-1 px-3 py-1.5 text-sm bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-700 rounded-md transition-colors">
                    <Copy className="w-4 h-4" /> Copy TSV
                  </button>
                  <button onClick={exportMarkdown} disabled={testCases.length === 0}
                    className="flex items-center gap-1 px-3 py-1.5 text-sm bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-700 rounded-md transition-colors">
                    <Download className="w-4 h-4" /> Export MD
                  </button>
                  <button onClick={exportCSV} disabled={testCases.length === 0}
                    className="flex items-center gap-1 px-3 py-1.5 text-sm bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-700 rounded-md transition-colors">
                    <Download className="w-4 h-4" /> Export CSV
                  </button>
                </div>
              </div>

              {isGenerating ? (
                <div className="flex-1 flex flex-col items-center justify-center text-slate-400 space-y-4">
                  <Loader2 className="w-12 h-12 animate-spin text-blue-500" />
                  <p>Analyzing story and generating comprehensive test cases...</p>
                </div>
              ) : testCases.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left border-collapse">
                    <thead className="text-xs text-slate-500 bg-slate-50 uppercase">
                      <tr>
                        <th className="px-4 py-3 border-b">ID / Title</th>
                        <th className="px-4 py-3 border-b">Type / Priority</th>
                        <th className="px-4 py-3 border-b">Preconditions / Test Data</th>
                        <th className="px-4 py-3 border-b">Steps / Expected Result</th>
                      </tr>
                    </thead>
                    <tbody>
                      {testCases.map((tc, idx) => (
                        <tr key={idx} className="border-b border-slate-100 hover:bg-slate-50 align-top">
                          <td className="px-4 py-3 space-y-2 w-1/4">
                            <div>
                              <div className="text-xs text-slate-500 mb-1">ID</div>
                              <input className="w-full px-2 py-1 border rounded bg-white text-sm" value={tc.id} onChange={e => handleTestCaseChange(idx, 'id', e.target.value)} />
                            </div>
                            <div>
                              <div className="text-xs text-slate-500 mb-1">Title</div>
                              <textarea className="w-full px-2 py-1 border rounded bg-white text-sm resize-none h-20" value={tc.title} onChange={e => handleTestCaseChange(idx, 'title', e.target.value)} />
                            </div>
                          </td>
                          <td className="px-4 py-3 space-y-2 w-1/6">
                            <div>
                              <div className="text-xs text-slate-500 mb-1">Type</div>
                              <input className="w-full px-2 py-1 border rounded bg-white text-sm" value={tc.type} onChange={e => handleTestCaseChange(idx, 'type', e.target.value)} />
                            </div>
                            <div>
                              <div className="text-xs text-slate-500 mb-1">Priority</div>
                              <input className="w-full px-2 py-1 border rounded bg-white text-sm" value={tc.priority} onChange={e => handleTestCaseChange(idx, 'priority', e.target.value)} />
                            </div>
                          </td>
                          <td className="px-4 py-3 space-y-2 w-1/4">
                            <div>
                              <div className="text-xs text-slate-500 mb-1">Preconditions</div>
                              <textarea className="w-full px-2 py-1 border rounded bg-white text-sm resize-none h-16" value={tc.preconditions} onChange={e => handleTestCaseChange(idx, 'preconditions', e.target.value)} />
                            </div>
                            <div>
                              <div className="text-xs text-slate-500 mb-1">Test Data</div>
                              <textarea className="w-full px-2 py-1 border rounded bg-white text-sm resize-none h-16" value={tc.test_data} onChange={e => handleTestCaseChange(idx, 'test_data', e.target.value)} />
                            </div>
                          </td>
                          <td className="px-4 py-3 space-y-2">
                            <div>
                              <div className="text-xs text-slate-500 mb-1">Steps (one per line)</div>
                              <textarea className="w-full px-2 py-1 border rounded bg-white text-sm resize-y min-h-[4rem]" value={tc.steps.join('\n')} onChange={e => handleTestCaseChange(idx, 'steps', e.target.value)} />
                            </div>
                            <div>
                              <div className="text-xs text-slate-500 mb-1">Expected Result</div>
                              <textarea className="w-full px-2 py-1 border rounded bg-white text-sm resize-y min-h-[4rem]" value={tc.expected_result} onChange={e => handleTestCaseChange(idx, 'expected_result', e.target.value)} />
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="flex-1 flex items-center justify-center text-slate-400">
                  No test cases generated yet. Enter details and click generate.
                </div>
              )}
            </div>

          </div>
        </div>
      </div>
    </div>
  );
}

export default App;
