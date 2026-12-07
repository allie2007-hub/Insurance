import { useEffect, useMemo, useState } from "react"; 

import { 

  AlertTriangle, 

  CheckCircle2, 

  FileText, 

  FileWarning, 

  RefreshCw, 

  ShieldCheck, 

  UploadCloud, 

  XCircle, 

} from "lucide-react"; 

import "./App.css"; 

  

const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://localhost:8000"; 

  

const statusSettings = { 

  COMPLIANT: { title: "Compliant", className: "green", Icon: CheckCircle2 }, 

  NON_COMPLIANT: { title: "Non-Compliant", className: "red", Icon: XCircle }, 

  HUMAN_REVIEW_REQUIRED: { title: "Human Review", className: "yellow", Icon: AlertTriangle }, 

  HUMAN_REVIEW: { title: "Human Review", className: "yellow", Icon: AlertTriangle }, 

  INCOMPLETE_SUBMISSION: { title: "Incomplete Submission", className: "orange", Icon: FileWarning }, 

  INCOMPLETE: { title: "Incomplete Submission", className: "orange", Icon: FileWarning }, 

}; 

  

function normalizeResult(raw, index = 0) { 

  const status = raw.status || raw.overall_status || raw.prediction || "HUMAN_REVIEW_REQUIRED"; 

  const checks = raw.checks || raw.compliance_summary || {}; 

  const extraction = raw.extraction || {}; 

  const association = raw.association || {}; 

  

  return { 

    id: raw.id || raw.package_id || `${raw.file || raw.filename || "package"}-${index}`, 

    company: raw.company || raw.named_insured || raw.package_name || "Uploaded Package", 

    file: raw.file || raw.filename || raw.pdf_package || "Uploaded PDF", 

    status, 

    label: raw.label || raw.ground_truth || "Not provided", 

    summary: raw.summary || raw.reason || "The review completed, but no summary was returned.", 

    pass: Number(checks.pass ?? checks.passed ?? raw.pass ?? 0), 

    review: Number(checks.review ?? checks.review_required ?? raw.review ?? 0), 

    missing: Number(checks.missing ?? raw.missing ?? 0), 

    fail: Number(checks.fail ?? checks.failed ?? raw.fail ?? 0), 

    findings: raw.findings || raw.reasons || raw.main_findings || [], 

    extraction: { 

      pages: extraction.pages ?? raw.pages ?? raw.pages_processed ?? 0, 

      records: extraction.records ?? raw.records ?? raw.records_processed ?? 0, 

      certificateHolder: 

        extraction.certificate_holder || raw.certificate_holder || "Not found", 

      evidence: extraction.evidence || raw.evidence || raw.combined_evidence || [], 

    }, 

    association: { 

      acord: association.acord_25 ?? association.acord ?? raw.acord_25_pages ?? 0, 

      endorsements: 

        association.endorsements ?? raw.endorsement_pages ?? raw.endorsements ?? 0, 

      groups: association.groups ?? raw.submission_groups ?? 0, 

      unresolved: association.unresolved ?? raw.unresolved_pages ?? 0, 

      note: association.note || raw.association_note || "No association note was returned.", 

    }, 

  }; 

} 

  

function App() { 

  const [results, setResults] = useState([]); 

  const [selectedId, setSelectedId] = useState(null); 

  const [uploadedFile, setUploadedFile] = useState(null); 

  const [processing, setProcessing] = useState(false); 

  const [loadingResults, setLoadingResults] = useState(true); 

  const [message, setMessage] = useState(""); 

  const [error, setError] = useState(""); 

  

  const selected = results.find((item) => item.id === selectedId) || results[0] || null; 

  

  const counts = useMemo(() => { 

    return results.reduce( 

      (totals, item) => { 

        if (item.status === "COMPLIANT") totals.compliant += 1; 

        else if (item.status === "NON_COMPLIANT") totals.nonCompliant += 1; 

        else if (item.status === "INCOMPLETE" || item.status === "INCOMPLETE_SUBMISSION") totals.incomplete += 1; 

        else totals.review += 1; 

        return totals; 

      }, 

      { compliant: 0, nonCompliant: 0, review: 0, incomplete: 0 } 

    ); 

  }, [results]); 

  

  async function loadResults() { 

    setLoadingResults(true); 

    setError(""); 

  

    try { 

      const response = await fetch(`${API_BASE}/api/results`); 

      if (!response.ok) throw new Error(`Results request failed (${response.status})`); 

  

      const data = await response.json(); 

      const rows = Array.isArray(data) ? data : data.results || []; 

      const normalized = rows.map(normalizeResult); 

  

      setResults(normalized); 

      setSelectedId((current) => current || normalized[0]?.id || null); 

      setMessage(`Loaded ${normalized.length} package result${normalized.length === 1 ? "" : "s"} from the Python API.`); 

    } catch (requestError) { 

      setError( 

        `Could not load saved results from ${API_BASE}/api/results. Start the Python API first. ${requestError.message}` 

      ); 

    } finally { 

      setLoadingResults(false); 

    } 

  } 

  

  useEffect(() => { 

    loadResults(); 

  }, []); 

  

  async function analyzePackage() { 

    if (!uploadedFile) return; 

  

    setProcessing(true); 

    setMessage(""); 

    setError(""); 

  

    try { 

      const formData = new FormData(); 

      formData.append("file", uploadedFile); 

  

      const response = await fetch(`${API_BASE}/api/review`, { 

        method: "POST", 

        body: formData, 

      }); 

  

      if (!response.ok) { 

        const detail = await response.text(); 

        throw new Error(detail || `Review request failed (${response.status})`); 

      } 

  

      const rawResult = await response.json(); 

      const newResult = normalizeResult(rawResult, results.length); 

  

      setResults((current) => { 

        const withoutDuplicate = current.filter( 

          (item) => item.id !== newResult.id && item.file !== newResult.file 

        ); 

        return [newResult, ...withoutDuplicate]; 

      }); 

      setSelectedId(newResult.id); 

      setMessage(`${newResult.file} was analyzed successfully.`); 

      setUploadedFile(null); 

    } catch (requestError) { 

      setError(`The package could not be analyzed. ${requestError.message}`); 

    } finally { 

      setProcessing(false); 

    } 

  } 

  

  const status = selected 

    ? statusSettings[selected.status] || statusSettings.HUMAN_REVIEW_REQUIRED 

    : null; 

  const StatusIcon = status?.Icon; 

  const totalChecks = selected 

    ? selected.pass + selected.review + selected.missing + selected.fail 

    : 0; 

  

  return ( 

    <div className="app"> 

      <header className="header"> 

        <div className="brand"> 

          <div className="logo"><ShieldCheck size={26} /></div> 

          <div> 

            <h1>Insurance Review Results</h1> 

            <p>R&O Construction Insurance Review System</p> 

          </div> 

          <button className="refresh-button" onClick={loadResults} disabled={loadingResults}> 

            <RefreshCw size={16} className={loadingResults ? "spin" : ""} /> 

            Refresh Results 

          </button> 

        </div> 

      </header> 

  

      <main className="container"> 

        <section className="upload-card"> 

          <div className="upload-info"> 

            <div className="section-title"> 

              <UploadCloud size={25} /> 

              <h2>Review a new insurance package</h2> 

            </div> 

            <p>Upload a PDF. The React app sends it to the Python review API and displays the returned result.</p> 

          </div> 

  

          <div className="upload-controls"> 

            <label className="file-picker"> 

              <FileText size={18} /> 

              {uploadedFile ? uploadedFile.name : "Choose PDF Package"} 

              <input 

                type="file" 

                accept=".pdf,application/pdf" 

                onChange={(event) => { 

                  setUploadedFile(event.target.files?.[0] || null); 

                  setMessage(""); 

                  setError(""); 

                }} 

              /> 

            </label> 

            <button 

              className="analyze-button" 

              onClick={analyzePackage} 

              disabled={!uploadedFile || processing} 

            > 

              {processing ? "Analyzing..." : "Analyze Package"} 

            </button> 

          </div> 

        </section> 

  

        {message && <div className="success-message">{message}</div>} 

        {error && <div className="error-message">{error}</div>} 

  

        <section className="metrics"> 

          <MetricCard title="Compliant" value={counts.compliant} subtitle="Safe to approve" color="green" /> 

          <MetricCard title="Non-Compliant" value={counts.nonCompliant} subtitle="Definite failure" color="red" /> 

          <MetricCard title="Human Review" value={counts.review} subtitle="Needs judgment" color="yellow" /> 

          <MetricCard title="Incomplete" value={counts.incomplete} subtitle="Missing evidence" color="orange" /> 

        </section> 

  

        {loadingResults && results.length === 0 ? ( 

          <div className="empty-state">Loading package results from the Python API...</div> 

        ) : !selected ? ( 

          <div className="empty-state"> 

            No package results are available yet. Upload a PDF or confirm that <code>/api/results</code> returns saved results. 

          </div> 

        ) : ( 

          <section className="dashboard"> 

            <aside className="company-list"> 

              <h2>Company Packages</h2> 

              <p className="small-text">{results.length} live result{results.length === 1 ? "" : "s"}. Click one to review it.</p> 

  

              {results.map((item) => { 

                const itemStatus = statusSettings[item.status] || statusSettings.HUMAN_REVIEW_REQUIRED; 

                const ItemIcon = itemStatus.Icon; 

                return ( 

                  <button 

                    key={item.id} 

                    className={selected.id === item.id ? "company-item selected" : "company-item"} 

                    onClick={() => setSelectedId(item.id)} 

                  > 

                    <strong>{item.company}</strong> 

                    <span className={`status-badge ${itemStatus.className}`}> 

                      <ItemIcon size={14} /> 

                      {itemStatus.title} 

                    </span> 

                    <small>{item.file}</small> 

                  </button> 

                ); 

              })} 

            </aside> 

  

            <section className="result-area"> 

              <div className={`result-summary ${status.className}`}> 

                <div className="result-heading"> 

                  <div> 

                    <span className="eyebrow">System Result</span> 

                    <h2>{selected.company}</h2> 

                    <p>{selected.file}</p> 

                  </div> 

                  <span className={`big-status ${status.className}`}> 

                    <StatusIcon size={18} /> 

                    {status.title} 

                  </span> 

                </div> 

                <div className="why-box"> 

                  <h3>Why did the system choose this result?</h3> 

                  <p>{selected.summary}</p> 

                </div> 

              </div> 

  

              <div className="detail-grid"> 

                <InfoCard title="Document Classification" subtitle="What the system recognized"> 

                  <div className="mini-grid"> 

                    <NumberBox label="Pages Read" value={selected.extraction.pages} /> 

                    <NumberBox label="Records Processed" value={selected.extraction.records} /> 

                  </div> 

                </InfoCard> 

  

                <InfoCard title="Extraction" subtitle="Important information found"> 

                  <div className="field-box"> 

                    <span>Certificate Holder</span> 

                    <strong>{selected.extraction.certificateHolder}</strong> 

                  </div> 

                  <p className="mini-heading">Coverage Evidence Found</p> 

                  <div className="tags"> 

                    {selected.extraction.evidence.length ? selected.extraction.evidence.map((item) => ( 

                      <span className="tag" key={item}>{item}</span> 

                    )) : <span className="muted">No coverage evidence returned.</span>} 

                  </div> 

                </InfoCard> 

  

                <InfoCard title="Association" subtitle="How the documents were connected"> 

                  <div className="association-grid"> 

                    <NumberBox label="ACORD 25" value={selected.association.acord} /> 

                    <NumberBox label="Endorsements" value={selected.association.endorsements} /> 

                    <NumberBox label="Groups" value={selected.association.groups} /> 

                    <NumberBox label="Unresolved" value={selected.association.unresolved} /> 

                  </div> 

                  <p className="association-note">{selected.association.note}</p> 

                </InfoCard> 

  

                <InfoCard title="Compliance Checks" subtitle="How the requirement checks finished"> 

                  <p className="checks-label">{selected.pass} of {totalChecks} checks passed</p> 

                  <div className="check-grid"> 

                    <CheckBox title="Pass" value={selected.pass} color="green" /> 

                    <CheckBox title="Review" value={selected.review} color="yellow" /> 

                    <CheckBox title="Missing" value={selected.missing} color="orange" /> 

                    <CheckBox title="Fail" value={selected.fail} color="red" /> 

                  </div> 

                </InfoCard> 

              </div> 

  

              <div className="findings-card"> 

                <div className="section-title"> 

                  <AlertTriangle size={22} /> 

                  <div> 

                    <h3>Main Findings</h3> 

                    <p>What most influenced the final result</p> 

                  </div> 

                </div> 

                <div className="findings"> 

                  {selected.findings.length ? selected.findings.map((finding, index) => ( 

                    <div className={`finding ${status.className}`} key={`${finding}-${index}`}> 

                      <span>{index + 1}</span> 

                      <p>{finding}</p> 

                    </div> 

                  )) : <p className="muted">No findings were returned.</p>} 

                </div> 

              </div> 

            </section> 

          </section> 

        )} 

      </main> 

    </div> 

  ); 

} 

  

function MetricCard({ title, value, subtitle, color }) { 

  return ( 

    <div className="metric-card"> 

      <div className={`metric-line ${color}`} /> 

      <span>{title}</span> 

      <strong>{value}</strong> 

      <small>{subtitle}</small> 

    </div> 

  ); 

} 

  

function InfoCard({ title, subtitle, children }) { 

  return ( 

    <div className="info-card"> 

      <h3>{title}</h3> 

      <p className="card-subtitle">{subtitle}</p> 

      <div className="info-content">{children}</div> 

    </div> 

  ); 

} 

  

function NumberBox({ label, value }) { 

  return ( 

    <div className="number-box"> 

      <strong>{value}</strong> 

      <span>{label}</span> 

    </div> 

  ); 

} 

  

function CheckBox({ title, value, color }) { 

  return ( 

    <div className={`check-box ${color}`}> 

      <strong>{value}</strong> 

      <span>{title}</span> 

    </div> 

  ); 

} 

  

export default App; 