import json
import shutil
import tempfile
from pathlib import Path
from threading import Lock

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware

import main as pipeline


app = FastAPI(title="Insurance Review API", version="1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

PROJECT_ROOT = Path(__file__).parent
DATASET_ROOT = (
    PROJECT_ROOT
    / "Sample_Documents"
    / "Subcontractor Insurance Packages"
)
CACHE_FILE = PROJECT_ROOT / "dashboard_results.json"
PROCESS_LOCK = Lock()


def clean_company_name(value, fallback):
    if not value:
        return fallback
    text = " ".join(str(value).split())
    # The named-insured field can include a full address. Keep the first line
    # when line breaks are available; otherwise keep a readable short value.
    first_line = str(value).splitlines()[0].strip()
    return first_line or text or fallback


def format_field_name(value):
    return str(value).replace("_", " ").replace(".", " ").title()


def summarize_checks(packages):
    counts = {
        "pass": 0,
        "review": 0,
        "missing": 0,
        "fail": 0,
    }

    findings_by_status = {
        "FAIL": [],
        "MISSING": [],
        "REVIEW_REQUIRED": [],
    }

    for package in packages:
        for name, result in (package.get("checks") or {}).items():
            status = str(result.get("status") or "").upper()
            reason = result.get("reason")

            if status == "PASS":
                counts["pass"] += 1

            elif status == "REVIEW_REQUIRED":
                counts["review"] += 1

            elif status == "MISSING":
                counts["missing"] += 1

            elif status == "FAIL":
                counts["fail"] += 1

            if status in findings_by_status:
                title = format_field_name(name)

                finding = (
                    f"{title}: {reason}"
                    if reason
                    else title
                )

                if finding not in findings_by_status[status]:
                    findings_by_status[status].append(finding)

    findings = (
        findings_by_status["FAIL"]
        + findings_by_status["MISSING"]
        + findings_by_status["REVIEW_REQUIRED"]
    )

    return counts, findings


def make_summary(status, findings):
    if findings:
        lead = {
            "COMPLIANT": "All configured requirements were confirmed.",
            "NON_COMPLIANT": "Definite compliance failures were found.",
            "HUMAN_REVIEW_REQUIRED": "One or more items require human judgment.",
            "INCOMPLETE_SUBMISSION": "Required evidence could not be confirmed.",
        }.get(status, "The insurance review completed.")
        return f"{lead} {findings[0]}"

    return {
        "COMPLIANT": "All configured requirements were confirmed. No unresolved issue remained.",
        "NON_COMPLIANT": "Definite compliance failures were found.",
        "HUMAN_REVIEW_REQUIRED": "The package requires human review before a final decision.",
        "INCOMPLETE_SUBMISSION": "Required documents or evidence were missing.",
    }.get(status, "The insurance review completed.")


def review_pdf(pdf_path, ground_truth=None):
    pdf_path = Path(pdf_path)

    page_records = pipeline.process_file(
        pdf_path,
        pipeline.analyze_document,
    )

    if not page_records:
        return {
            "id": pdf_path.name,
            "company": pdf_path.stem,
            "file": pdf_path.name,
            "status": "INCOMPLETE_SUBMISSION",
            "label": ground_truth or "Not provided",
            "summary": "No supported insurance records were found in the uploaded PDF.",
            "checks": {"pass": 0, "review": 0, "missing": 1, "fail": 0},
            "findings": ["No supported insurance records were found"],
            "extraction": {
                "pages": 0,
                "records": 0,
                "certificate_holder": "Not found",
                "evidence": [],
            },
            "association": {
                "acord_25": 0,
                "endorsements": 0,
                "groups": 0,
                "unresolved": 0,
                "note": "No records were available for association.",
            },
        }

    association_batch = pipeline.associate_batch(page_records)
    packages = []

    for submission in association_batch.get("submissions", []):
        packages.append(
            pipeline.build_submission_package(
                pdf_path.stem,
                pdf_path.parent,
                submission,
            )
        )

    status = pipeline.determine_package_status(packages)
    counts, findings = summarize_checks(packages)

    primary = next(
        (package for package in packages if package.get("group_type") == "ACORD_BASED"),
        packages[0] if packages else {},
    )

    named_insured = primary.get("named_insured")
    evidence = sorted(
        {
            tag
            for package in packages
            for tag in (package.get("evidence") or [])
        }
    )
    endorsements = sum(
        len(package.get("associated_endorsements") or [])
        for package in packages
    )
    unresolved = len(association_batch.get("unassociated_records", []))

    if unresolved:
        association_note = (
            f"{unresolved} page(s) could not be assigned to a submission group."
        )
    elif len(packages) > 1:
        association_note = (
            f"All records were assigned, but the package produced {len(packages)} submission groups."
        )
    else:
        association_note = "All ACORD and endorsement records were assigned to a submission group."

    certificate_holder = "Not found"
    for record in page_records:
        schema = record.get("schema") or {}
        if schema.get("document_type") == "ACORD_25":
            certificate_holder = schema.get("certificate_holder") or "Not found"
            break

    return {
        "id": pdf_path.name,
        "company": clean_company_name(named_insured, pdf_path.stem),
        "file": pdf_path.name,
        "status": status,
        "label": ground_truth or "Not provided",
        "summary": make_summary(status, findings),
        "checks": counts,
        "findings": findings,
        "extraction": {
            "pages": len(page_records),
            "records": len(page_records),
            "certificate_holder": certificate_holder,
            "evidence": [format_field_name(item) for item in evidence],
        },
        "association": {
            "acord_25": association_batch.get("acord_count", 0),
            "endorsements": endorsements,
            "groups": len(packages),
            "unresolved": unresolved,
            "note": association_note,
        },
    }


def load_cache():
    if not CACHE_FILE.exists():
        return []
    try:
        data = json.loads(CACHE_FILE.read_text(encoding="utf-8"))
        return data if isinstance(data, list) else []
    except (OSError, json.JSONDecodeError):
        return []


def save_cache(results):
    CACHE_FILE.write_text(
        json.dumps(results, indent=2, ensure_ascii=False),
        encoding="utf-8",
    )


def process_dataset():
    if not DATASET_ROOT.exists():
        raise FileNotFoundError(
            f"Dataset folder was not found: {DATASET_ROOT.resolve()}"
        )

    results = []
    for label_name, ground_truth in pipeline.LABEL_TO_GROUND_TRUTH.items():
        label_folder = DATASET_ROOT / label_name
        if not label_folder.exists():
            continue

        pdf_files = sorted(
            path
            for path in label_folder.rglob("*")
            if path.is_file() and path.suffix.lower() == ".pdf"
        )

        for pdf_path in pdf_files:
            try:
                results.append(review_pdf(pdf_path, ground_truth))
            except Exception as error:  # noqa: BLE001
                results.append(
                    {
                        "id": pdf_path.name,
                        "company": pdf_path.stem,
                        "file": pdf_path.name,
                        "status": "HUMAN_REVIEW_REQUIRED",
                        "label": ground_truth,
                        "summary": f"The package could not be fully processed: {error}",
                        "checks": {"pass": 0, "review": 1, "missing": 0, "fail": 0},
                        "findings": [str(error)],
                        "extraction": {
                            "pages": 0,
                            "records": 0,
                            "certificate_holder": "Not found",
                            "evidence": [],
                        },
                        "association": {
                            "acord_25": 0,
                            "endorsements": 0,
                            "groups": 0,
                            "unresolved": 0,
                            "note": "Processing did not complete.",
                        },
                    }
                )

    save_cache(results)
    return results


@app.get("/")
def home():
    return {"message": "Insurance Review API is running"}


@app.get("/api/results")
def get_results(refresh: bool = False):
    with PROCESS_LOCK:
        cached = load_cache()
        if cached and not refresh:
            return {"results": cached}

        try:
            return {"results": process_dataset()}
        except Exception as error:  # noqa: BLE001
            raise HTTPException(status_code=500, detail=str(error)) from error


@app.post("/api/review")
async def review_uploaded_package(file: UploadFile = File(...)):
    if not file.filename or not file.filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Please upload a PDF file.")

    with tempfile.TemporaryDirectory(prefix="insurance_review_") as temp_dir:
        safe_name = Path(file.filename).name
        saved_path = Path(temp_dir) / safe_name

        with saved_path.open("wb") as destination:
            shutil.copyfileobj(file.file, destination)

        try:
            with PROCESS_LOCK:
                result = review_pdf(saved_path)
                cached = load_cache()
                cached = [item for item in cached if item.get("file") != result["file"]]
                cached.insert(0, result)
                save_cache(cached)
                return result
        except Exception as error:  # noqa: BLE001
            raise HTTPException(status_code=500, detail=str(error)) from error
