# Insurance Review System

**Final project prototype for R&O Construction | Team 8**

## Overview

This project helps reviewers examine subcontractor insurance packages. It reads PDF documents with Azure AI Document Intelligence, extracts insurance information, associates endorsements with policies, checks requirements using Python rules, and displays package-level results in a React dashboard.

The prototype is a **decision-support tool**, not an automatic insurance approval authority. R&O reviewers remain responsible for final decisions.

## What the system does

1. Reads insurance PDFs using Azure AI Document Intelligence.
2. Identifies document types and extracts policy details, dates, limits, and endorsement wording.
3. Connects supporting endorsements to the relevant policies.
4. Applies the project's compliance rules and explains the result.
5. Displays the results through a FastAPI backend and React frontend.

### Possible outcomes

| Status | Meaning | Suggested next step |
| --- | --- | --- |
| **COMPLIANT** | Required checks pass without unresolved issues. | Review and approve according to R&O procedures. |
| **NON-COMPLIANT** | A definite requirement failure was found. | Request a corrected submission. |
| **HUMAN REVIEW REQUIRED** | An exclusion, ambiguity, or job-scope question needs judgment. | Have a reviewer examine the evidence. |
| **INCOMPLETE SUBMISSION** | Required documentation or reliable policy association is missing. | Request missing or corrected documents. |

## Prerequisites

Install or obtain:

- Python and `pip` (use a Python version compatible with the project's dependencies).
- Node.js and npm (for the React dashboard).
- Git, or download the repository as a ZIP.
- An Azure subscription with access to an **Azure AI Document Intelligence** resource.
- Authorization to process the insurance documents used for testing.

> **Handoff check:** Confirm the supported Python and Node.js versions and commit a complete root-level `requirements.txt` before treating these instructions as final.

## 1. Download the repository

In Windows PowerShell:

```powershell
git clone https://github.com/allie2007-hub/Insurance.git
cd Insurance
```

Alternatively, use **Code > Download ZIP** on GitHub and extract the project.

## 2. Configure Python

From the repository root:

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
```

If PowerShell prevents activation, use the virtual environment's Python directly, for example:

```powershell
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

> **Handoff check:** If `requirements.txt` is missing, the project team must create and verify it before delivery. Do not assume the dependency installation step works until tested on a clean environment.

## 3. Set up Azure AI Document Intelligence

1. Sign in to the [Azure portal](https://portal.azure.com/).
2. Open an existing **Document Intelligence** resource or create one under an authorized Azure subscription.
3. Open **Keys and Endpoint** for that resource.
4. Copy the endpoint and a key. **Never put a real key in GitHub or documentation.**
5. In the PowerShell terminal where you will run the Python application, set:

```powershell
$env:AZURE_DOC_INTEL_KEY="YOUR_KEY_HERE"
$env:AZURE_DOC_INTEL_ENDPOINT="https://YOUR-RESOURCE.cognitiveservices.azure.com/"
```

These variables last for the current PowerShell session. If you open another terminal for a process that also needs Azure access, configure them there too.

> **Handoff check:** Verify that the current code reads these exact environment variable names. If the code uses different names, update the README or code consistently.

**Security:** Use R&O-approved Azure resources and storage. Do not upload confidential subcontractor documents to a public repository. Do not commit `.env` files, API keys, or generated results containing sensitive information.

## 4. Run the Python processing pipeline

From the repository root, with Azure configuration available:

```powershell
python main.py
```

The processing pipeline reads its configured input documents and produces package-level review results.

> **Handoff check:** Document the **exact input folder**, how to add a new PDF, and the **output location** from the final `main.py` configuration. Confirm whether the pipeline must run before opening the dashboard or whether dashboard uploads trigger processing themselves.

## 5. Start the backend API

Open a **second** PowerShell terminal in the repository root. Activate the virtual environment if needed, then run:

```powershell
python -m uvicorn api:app --reload --port 8000
```

For local development, the API should be accessible at:

- API: `http://127.0.0.1:8000`
- Interactive API documentation: `http://127.0.0.1:8000/docs`

Keep this terminal running while using the dashboard. `--reload` is intended for development, not production deployment.

## 6. Start the React dashboard

Open a **third** PowerShell terminal from the repository root:

```powershell
cd frontend
npm install
npm run dev
```

Open the local address printed by the terminal, commonly `http://localhost:5173`.

The frontend must be configured to communicate with the backend on port `8000`. If the dashboard cannot load results, check the backend terminal and the frontend API URL configuration.

## 7. How to use the dashboard

1. Start the backend and frontend using the commands above.
2. Open the dashboard in a browser.
3. Upload or select an authorized insurance PDF, according to the available dashboard controls.
4. Open the package to see its status and supporting reasons.
5. Review any missing evidence, failed checks, and items marked for human review.
6. Make the final business decision according to R&O procedures.

## 8. Run tests

From the repository root with the Python environment active:

```powershell
python -m pytest
```

If `pytest` is not installed, add it to the documented development dependencies. Tests should be run again after changing extraction, association, or compliance rules.

## 9. Project structure

```text
Insurance/
├── main.py                 # Main processing pipeline
├── api.py                  # FastAPI backend
├── frontend/               # React dashboard
├── classifiers/            # Document classification
├── extractors/             # Insurance field extraction
├── association/            # Policy and endorsement association
├── rules/                  # Compliance checks
├── schemas/                # Data structures
├── tests/                  # Automated tests
├── reference/              # Supporting reference material
└── README.md               # Setup and handoff guide
```

Some additional folders and files support sample inputs and development utilities. Their contents should be reviewed before sharing outside the team.

## 10. Known limitations

- The final evaluation used **12 labeled insurance packages**, which is not enough to establish broad production accuracy.
- Some packages need human review for exclusions, job scope, ambiguous wording, or document association.
- Missing or conflicting evidence may result in **INCOMPLETE SUBMISSION**.
- The system should not be used to automatically approve insurance without R&O's review and governance.
- Azure usage requires an authorized subscription and may incur service charges.
- Further validation is needed before use with new carriers, document formats, and subcontractor types.

## 11. Troubleshooting

| Problem | Check |
| --- | --- |
| `python` not recognized | Install Python and reopen PowerShell. |
| Missing Python module | Activate the virtual environment and install documented dependencies. |
| Azure authentication error | Confirm the resource, endpoint, key, permissions, and environment variable names. |
| `uvicorn` not found | Install backend dependencies into the active Python environment. |
| `npm` not recognized | Install Node.js and reopen PowerShell. |
| Dashboard cannot reach backend | Confirm the API is running on port 8000 and frontend API URL is correct. |
| Package requires Human Review | Read the reasons and have an authorized reviewer assess the evidence. |

## 12. Handoff and support

This prototype was developed by **Team 8** for **R&O Construction** as a final academic project.

Handoff materials should include the final repository, project report, setup instructions, test results, known limitations, and a secure process for obtaining Azure access. The team welcomes follow-up questions or clarification after the project ends.
---

