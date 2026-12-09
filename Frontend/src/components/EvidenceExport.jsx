import React, { useMemo, useState } from "react";

function downloadFile(content, filename, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function csvCell(value) {
  return `"${String(value ?? "").replace(/"/g, '""')}"`;
}

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

export default function EvidenceExport({ history = [] }) {
  const [exportType, setExportType] = useState("JSON");
  const [selectedIds, setSelectedIds] = useState([]);

  // Shared evidence is view-only. Export is restricted to evidence uploaded by the current user.
  const rows = useMemo(() => history.filter((item) => item.is_owner !== false).map((item) => {
    const file = item.file || {};
    const investigation = item.investigation || {};
    const report = item.analysis?.final_report || {};

    return {
      id: String(file.id ?? investigation.id ?? ""),
      filename: file.original_filename || investigation.title || "Uploaded evidence",
      uploaded_at: file.uploaded_at || "",
      uploaded_by: item.uploaded_by?.email || "",
      status: investigation.status || "unknown",
      events_analyzed: report.total_events ?? item.analysis?.analyzed_events?.length ?? 0,
      correlations: report.total_correlations ?? item.analysis?.correlations?.length ?? 0,
      potential_contradictions: report.total_potential_contradictions ?? item.analysis?.contradictions?.length ?? 0,
      threat_indicators: report.total_threat_indicators ?? item.analysis?.threat_findings?.length ?? 0,
      summary: report.summary || "",
      original: item
    };
  }), [history]);

  const selectedRows = rows.filter((row) => selectedIds.includes(row.id));

  const toggleFile = (id) => {
    setSelectedIds((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id]
    );
  };

  const exportFiles = (items) => {
    if (!items.length) {
      alert("Please select at least one file to export.");
      return;
    }

    if (exportType === "JSON") {
      downloadFile(
        JSON.stringify({
          exported_at: new Date().toISOString(),
          uploads: items.map((row) => row.original)
        }, null, 2),
        items.length === 1 ? `${items[0].filename}.json` : "sercr-selected-uploads.json",
        "application/json"
      );
      return;
    }

    if (exportType === "CSV") {
      const headers = [
        "filename", "uploaded_at", "uploaded_by", "status",
        "events_analyzed", "correlations", "potential_contradictions",
        "threat_indicators", "summary"
      ];
      const csvRows = [
        headers.map(csvCell).join(","),
        ...items.map((row) => headers.map((key) => csvCell(row[key])).join(","))
      ];
      downloadFile(
        "\uFEFF" + csvRows.join("\r\n"),
        items.length === 1 ? "sercr-single-upload.csv" : "sercr-selected-uploads.csv",
        "text/csv;charset=utf-8;"
      );
      return;
    }

    const printWindow = window.open("", "_blank");
    if (!printWindow) {
      alert("Please allow pop-ups to export PDF.");
      return;
    }

    const tableRows = items.map((row) => `
      <tr>
        <td>${escapeHTML(row.filename)}</td>
        <td>${escapeHTML(row.uploaded_at)}</td>
        <td>${escapeHTML(row.status)}</td>
        <td>${row.events_analyzed}</td>
        <td>${row.potential_contradictions}</td>
        <td>${row.threat_indicators}</td>
        <td>${escapeHTML(row.summary)}</td>
      </tr>
    `).join("");

    printWindow.document.write(`
      <!DOCTYPE html>
      <html><head><title>SERCR Evidence Export</title>
      <style>
        body { font-family: Arial, sans-serif; padding: 24px; }
        table { width: 100%; border-collapse: collapse; }
        th, td { border: 1px solid #999; padding: 8px; text-align: left; }
        th { background: #eee; }
      </style></head><body>
      <h2>SERCR Evidence Export</h2>
      <p>Exported ${items.length} selected file(s)</p>
      <table>
        <thead><tr><th>File</th><th>Uploaded</th><th>Status</th><th>Events</th><th>Contradictions</th><th>Threats</th><th>Summary</th></tr></thead>
        <tbody>${tableRows}</tbody>
      </table>
      </body></html>
    `);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => {
      printWindow.print();
    }, 300);
  };

  const allSelected = rows.length > 0 && rows.every((row) => selectedIds.includes(row.id));

  return (
    <section className="tab-content active">
      <div className="section-card">
        <h2><i className="fa-solid fa-file-export" /> Export Investigation Data</h2>
        <p>Select your own uploads to export. Evidence shared with you is view-only and cannot be exported.</p>

        <div className="report-stat-grid">
          <div><strong>{rows.length}</strong><span>Uploaded files</span></div>
          <div><strong>{selectedRows.length}</strong><span>Selected files</span></div>
          <div><strong>{rows.reduce((sum, row) => sum + Number(row.events_analyzed || 0), 0)}</strong><span>Events analyzed</span></div>
        </div>

        <div className="form-group">
          <label htmlFor="export-format">Export format</label>
          <select id="export-format" value={exportType} onChange={(event) => setExportType(event.target.value)}>
            <option value="JSON">JSON</option>
            <option value="CSV">CSV</option>
            <option value="PDF">PDF</option>
          </select>
        </div>

        <button type="button" className="submit-btn" onClick={() => exportFiles(selectedRows)} disabled={!selectedRows.length}>
          <i className="fa-solid fa-download" /> Export Selected ({selectedRows.length})
        </button>

        <button type="button" className="secondary-btn" onClick={() => exportFiles(rows)} disabled={!rows.length}>
          <i className="fa-solid fa-file-export" /> Export All ({rows.length})
        </button>
      </div>

      <div className="section-card">
        <h2>Uploaded Files — Select What You Need</h2>
        {rows.length === 0 ? <p>No uploaded evidence is available to export.</p> : (
          <div className="table-scroll">
            <table className="admin-users-table">
              <thead>
                <tr>
                  <th>
                    <input
                      type="checkbox"
                      aria-label="Select all files"
                      checked={allSelected}
                      onChange={() => setSelectedIds(allSelected ? [] : rows.map((row) => row.id))}
                    />
                  </th>
                  <th>File</th><th>Status</th><th>Events</th><th>Contradictions</th><th>Threats</th>
                  <th>Export</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td>
                      <input
                        type="checkbox"
                        aria-label={`Select ${row.filename}`}
                        checked={selectedIds.includes(row.id)}
                        onChange={() => toggleFile(row.id)}
                      />
                    </td>
                    <td>{row.filename}</td>
                    <td>{row.status}</td>
                    <td>{row.events_analyzed}</td>
                    <td>{row.potential_contradictions}</td>
                    <td>{row.threat_indicators}</td>
                    <td>
                      <button type="button" className="secondary-btn" onClick={() => exportFiles([row])}>
                        Export this file
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
