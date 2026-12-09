import React, { useState } from "react";
import {
  getUploadedFileContent,
  getEvidencePermissions,
  updateEvidencePermissions,
} from "../api";

function formatSize(bytes = 0) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function roleLabel(role) {
  return role === "admin" ? "Administrator" : "Test Analyst";
}

export default function UploadHistory({ history = [], onView, currentUser }) {
  const [expandedFileId, setExpandedFileId] = useState(null);
  const [originalContents, setOriginalContents] = useState({});
  const [contentLoadingId, setContentLoadingId] = useState(null);
  const [contentErrors, setContentErrors] = useState({});
  const [shareEditorId, setShareEditorId] = useState(null);
  const [permissionsByFile, setPermissionsByFile] = useState({});
  const [shareLoadingId, setShareLoadingId] = useState(null);
  const [shareSavingId, setShareSavingId] = useState(null);
  const [shareErrors, setShareErrors] = useState({});
  const [shareMessages, setShareMessages] = useState({});
  const [savedRoleOverrides, setSavedRoleOverrides] = useState({});
  const [tableFilters, setTableFilters] = useState({
    owned: { search: "", status: "all", sort: "newest", page: 1 },
    shared: { search: "", status: "all", sort: "newest", page: 1 },
  });

  const toggleOriginalContent = async (fileId) => {
    if (expandedFileId === fileId) {
      setExpandedFileId(null);
      return;
    }
    setExpandedFileId(fileId);
    if (originalContents[fileId] !== undefined) return;
    try {
      setContentLoadingId(fileId);
      setContentErrors((old) => ({ ...old, [fileId]: "" }));
      const result = await getUploadedFileContent(fileId);
      setOriginalContents((old) => ({ ...old, [fileId]: result.content || "" }));
    } catch (error) {
      setContentErrors((old) => ({ ...old, [fileId]: error.message || "Could not load original file content." }));
    } finally {
      setContentLoadingId(null);
    }
  };

  const openShareEditor = async (fileId) => {
    if (shareEditorId === fileId) {
      setShareEditorId(null);
      return;
    }
    setShareEditorId(fileId);
    if (permissionsByFile[fileId]) return;
    try {
      setShareLoadingId(fileId);
      const result = await getEvidencePermissions(fileId);
      setPermissionsByFile((old) => ({ ...old, [fileId]: result.roles || [] }));
    } catch (error) {
      setShareErrors((old) => ({ ...old, [fileId]: error.message || "Could not load sharing permissions." }));
    } finally {
      setShareLoadingId(null);
    }
  };

  const toggleRole = (fileId, role) => {
    setPermissionsByFile((old) => {
      const current = old[fileId] || [];
      return {
        ...old,
        [fileId]: current.includes(role) ? current.filter((item) => item !== role) : [...current, role],
      };
    });
  };

  const savePermissions = async (fileId) => {
    try {
      setShareSavingId(fileId);
      setShareErrors((old) => ({ ...old, [fileId]: "" }));
      const result = await updateEvidencePermissions(fileId, permissionsByFile[fileId] || []);
      setPermissionsByFile((old) => ({ ...old, [fileId]: result.roles || [] }));
      setSavedRoleOverrides((old) => ({ ...old, [fileId]: result.roles || [] }));
      setShareMessages((old) => ({ ...old, [fileId]: "Viewing access updated successfully." }));
    } catch (error) {
      setShareErrors((old) => ({ ...old, [fileId]: error.message || "Could not update sharing permissions." }));
    } finally {
      setShareSavingId(null);
    }
  };

  const owned = history.filter((item) => item.is_owner !== false);
  const shared = history.filter((item) => item.is_owner === false);

  const renderRows = (items, canManage) => items.map((item) => {
    const file = item.file || {};
    const investigation = item.investigation || {};
    const report = item.analysis?.final_report || {};
    const fileId = file.id;
    const status = investigation.status || "unknown";
    const sharedRoles = item.is_owner === false ? [item.shared_access_role] : (savedRoleOverrides[fileId] ?? item.shared_roles ?? []);
    const accessLabel = sharedRoles.length ? sharedRoles.map(roleLabel).join(" + ") : "Private";
    const isExpanded = expandedFileId === fileId;
    const isShareOpen = shareEditorId === fileId;
    return (
      <React.Fragment key={fileId || investigation.id}>
        <tr>
          <td><strong>{file.original_filename || investigation.title || "Uploaded evidence"}</strong></td>
          <td>{(file.file_type || "file").toUpperCase()}</td>
          <td>{file.uploaded_at ? new Date(file.uploaded_at).toLocaleString() : "N/A"}</td>
          <td><span className={`badge ${status === "completed" ? "verified" : status === "failed" ? "danger" : "warning"}`}>{status}</span></td>
          <td>{item.uploaded_by?.full_name || "You"}</td>
          <td>{accessLabel}</td>
          <td>{report.total_events ?? item.analysis?.analyzed_events?.length ?? 0} events</td>
          <td className="table-actions-cell">
            <button type="button" className="small-action" onClick={() => onView(item)} disabled={!item.analysis}>View Analysis</button>
            <button type="button" className="small-action" onClick={() => toggleOriginalContent(fileId)} disabled={contentLoadingId === fileId}>
              {contentLoadingId === fileId ? "Loading..." : isExpanded ? "Hide File" : "View File"}
            </button>
            {canManage && <button type="button" className="small-action" onClick={() => openShareEditor(fileId)}>
              {isShareOpen ? "Close Access" : "Manage Access"}
            </button>}
          </td>
        </tr>
        {isShareOpen && canManage && (
          <tr className="table-detail-row"><td colSpan="8">
            <div className="evidence-share-editor">
              <strong>Grant viewing access for this evidence</strong>
              <p>Only selected roles can view this evidence and its saved analysis. Access is private by default.</p>
              {shareLoadingId === fileId ? <span>Loading permissions...</span> : (
                <div className="evidence-share-options">
                  <label><input type="checkbox" checked={(permissionsByFile[fileId] || []).includes("analyst")} onChange={() => toggleRole(fileId, "analyst")} /> Test Analyst</label>
                  <label><input type="checkbox" checked={(permissionsByFile[fileId] || []).includes("admin")} onChange={() => toggleRole(fileId, "admin")} /> Administrator</label>
                  <button type="button" className="submit-btn" onClick={() => savePermissions(fileId)} disabled={shareSavingId === fileId || shareLoadingId === fileId}>
                    {shareSavingId === fileId ? "Saving..." : "Save Access"}
                  </button>
                </div>
              )}
              {shareErrors[fileId] && <p className="error-msg">{shareErrors[fileId]}</p>}
              {shareMessages[fileId] && <p className="success-msg">{shareMessages[fileId]}</p>}
            </div>
          </td></tr>
        )}
        {isExpanded && (
          <tr className="table-detail-row"><td colSpan="8">
            <div className="original-file-viewer">
              <h4>Original uploaded data</h4>
              {contentErrors[fileId] && <p className="error-msg">{contentErrors[fileId]}</p>}
              {originalContents[fileId] !== undefined && <pre>{originalContents[fileId]}</pre>}
            </div>
          </td></tr>
        )}
      </React.Fragment>
    );
  });

  const updateTableFilter = (key, field, value) => {
    setTableFilters((old) => ({ ...old, [key]: { ...old[key], [field]: value, ...(field === "page" ? {} : { page: 1 }) } }));
  };

  const renderTable = (items, canManage, tableKey) => {
    if (items.length === 0) return <div className="empty-state"><i className="fa-regular fa-folder-open" /><p>{canManage ? "No uploaded evidence yet." : "No evidence has been shared with your role."}</p></div>;
    const filters = tableFilters[tableKey];
    const filtered = items.filter((item) => {
      const name = item.file?.original_filename || item.investigation?.title || "";
      const owner = item.uploaded_by?.full_name || "";
      const status = item.investigation?.status || "unknown";
      return `${name} ${owner}`.toLowerCase().includes(filters.search.toLowerCase()) && (filters.status === "all" || status === filters.status);
    }).sort((a, b) => {
      const left = new Date(a.file?.uploaded_at || 0).getTime();
      const right = new Date(b.file?.uploaded_at || 0).getTime();
      return filters.sort === "oldest" ? left - right : right - left;
    });
    const pageSize = 8;
    const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
    const currentPage = Math.min(filters.page, pageCount);
    const pageItems = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);
    return (
      <>
        <div className="table-toolbar">
          <input type="search" placeholder="Search filename or owner..." value={filters.search} onChange={(event) => updateTableFilter(tableKey, "search", event.target.value)} />
          <select value={filters.status} onChange={(event) => updateTableFilter(tableKey, "status", event.target.value)} aria-label="Filter by status">
            <option value="all">All statuses</option><option value="completed">Completed</option><option value="processing">Processing</option><option value="pending">Pending</option><option value="failed">Failed</option>
          </select>
          <select value={filters.sort} onChange={(event) => updateTableFilter(tableKey, "sort", event.target.value)} aria-label="Sort upload date">
            <option value="newest">Newest first</option><option value="oldest">Oldest first</option>
          </select>
        </div>
        <div className="table-scroll">
          <table className="admin-users-table evidence-records-table">
            <thead><tr><th>File Name</th><th>Type</th><th>Upload Date</th><th>Status</th><th>Owner</th><th>Shared With</th><th>Events</th><th>Actions</th></tr></thead>
            <tbody>{renderRows(pageItems, canManage)}</tbody>
          </table>
        </div>
        <div className="table-pagination"><span>{filtered.length} records · Page {currentPage} of {pageCount}</span><div><button type="button" className="small-action" disabled={currentPage <= 1} onClick={() => updateTableFilter(tableKey, "page", currentPage - 1)}>Previous</button><button type="button" className="small-action" disabled={currentPage >= pageCount} onClick={() => updateTableFilter(tableKey, "page", currentPage + 1)}>Next</button></div></div>
      </>
    );
  };

  return (
    <section className="tab-content active">
      <div className="section-card">
        <div className="history-heading">
          <div>
            <h2><i className="fa-solid fa-clock-rotate-left" /> {currentUser?.role === "admin" || currentUser?.role === "analyst" ? "My Evidence" : "My Upload History"}</h2>
            <p>Review your uploaded evidence, analysis findings, and control who can view each file.</p>
          </div>
          <span className="history-count">{owned.length} uploads</span>
        </div>
        {renderTable(owned, true, "owned")}
      </div>
      {(currentUser?.role === "admin" || currentUser?.role === "analyst") && <div className="section-card">
        <div className="history-heading"><div><h2><i className="fa-solid fa-share-nodes" /> Evidence Shared With Me</h2><p>Evidence owners have granted viewing access to your role.</p></div><span className="history-count">{shared.length} files</span></div>
        {renderTable(shared, false, "shared")}
      </div>}
    </section>
  );
}
