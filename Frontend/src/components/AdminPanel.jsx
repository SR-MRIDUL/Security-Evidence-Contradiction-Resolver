import React, { useEffect, useState } from "react";
import { getAdminUsers, updateUserRole, updateUserStatus, getAdminAgents, updateAdminAgent } from "../api";

const ROLE_LABELS = {
  user: "Normal User",
  analyst: "Test Analyst",
  admin: "Administrator",
};

export default function AdminPanel({ currentUser, history = [], onViewEvidence }) {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [savingUserId, setSavingUserId] = useState(null);
  const [agents, setAgents] = useState([]);
  const [agentsLoading, setAgentsLoading] = useState(true);
  const [savingAgentKey, setSavingAgentKey] = useState(null);
  const [evidenceSearch, setEvidenceSearch] = useState("");
  const [evidencePage, setEvidencePage] = useState(1);
  const [evidenceSort, setEvidenceSort] = useState("newest");

  const accessibleEvidence = history.filter((item) => {
    const name = item.file?.original_filename || "";
    const owner = item.uploaded_by?.full_name || "";
    return `${name} ${owner}`.toLowerCase().includes(evidenceSearch.toLowerCase());
  }).sort((a, b) => {
    const left = new Date(a.file?.uploaded_at || 0).getTime();
    const right = new Date(b.file?.uploaded_at || 0).getTime();
    return evidenceSort === "oldest" ? left - right : right - left;
  });
  const evidencePageSize = 8;
  const evidencePageCount = Math.max(1, Math.ceil(accessibleEvidence.length / evidencePageSize));
  const visibleEvidence = accessibleEvidence.slice((Math.min(evidencePage, evidencePageCount) - 1) * evidencePageSize, Math.min(evidencePage, evidencePageCount) * evidencePageSize);

  const refresh = async () => {
    try {
      setError("");
      setLoading(true);
      setUsers(await getAdminUsers());
    } catch (err) {
      setError(err.message || "Could not load users.");
    } finally {
      setLoading(false);
    }
  };

  const refreshAgents = async () => {
    try {
      setAgentsLoading(true);
      const records = await getAdminAgents();
      setAgents(records);
    } catch (err) {
      setError(err.message || "Could not load agent settings.");
    } finally {
      setAgentsLoading(false);
    }
  };

  useEffect(() => { refresh(); refreshAgents(); }, []);

  const toggleAgent = async (agent) => {
    if (agent.required) return;
    const next = !agent.enabled;
    try {
      setSavingAgentKey(agent.key);
      setError("");
      await updateAdminAgent(agent.key, next);
      setAgents((current) => current.map((item) => item.key === agent.key ? { ...item, enabled: next } : item));
    } catch (err) {
      setError(err.message || "Agent setting update failed.");
    } finally {
      setSavingAgentKey(null);
    }
  };

  const changeRole = async (user, role) => {
    if (role === user.role) return;
    if (user.id === currentUser?.id) {
      setError("You cannot change your own administrator role here.");
      return;
    }
    if (!window.confirm(`Change ${user.full_name}'s role to ${ROLE_LABELS[role]}?`)) return;
    try {
      setSavingUserId(user.id);
      setError("");
      await updateUserRole(user.id, role);
      await refresh();
    } catch (err) {
      setError(err.message || "Role update failed.");
    } finally {
      setSavingUserId(null);
    }
  };

  const changeStatus = async (user) => {
    if (user.id === currentUser?.id) return;
    const next = !user.is_active;
    if (!window.confirm(`${next ? "Activate" : "Deactivate"} ${user.full_name}?`)) return;
    try {
      setSavingUserId(user.id);
      setError("");
      await updateUserStatus(user.id, next);
      await refresh();
    } catch (err) {
      setError(err.message || "Account status update failed.");
    } finally {
      setSavingUserId(null);
    }
  };

  return (
    <section className="tab-content active">
      <div className="section-card">
        <div className="admin-heading">
          <div>
            <h2><i className="fa-solid fa-user-shield" /> Administration & Access Control</h2>
            <p>Manage registered users, assign Test Analyst roles and control administrator access.</p>
          </div>
          <button className="secondary-btn" onClick={refresh} disabled={loading}>Refresh users</button>
        </div>

        <div className="section-card">
        <div className="admin-heading">
          <div>
            <h2><i className="fa-solid fa-folder-open" /> Admin Evidence Management</h2>
            <p>Only your own evidence and evidence explicitly shared with the Administrator role appears here.</p>
          </div>
          <span className="history-count">{history.length} accessible records</span>
        </div>
        <div className="table-toolbar">
          <input type="search" placeholder="Search filename or owner..." value={evidenceSearch} onChange={(event) => { setEvidenceSearch(event.target.value); setEvidencePage(1); }} />
          <select value={evidenceSort} onChange={(event) => setEvidenceSort(event.target.value)} aria-label="Sort evidence by upload date"><option value="newest">Newest first</option><option value="oldest">Oldest first</option></select>
        </div>
        {history.length === 0 ? <div className="empty-state"><p>No evidence has been shared with the Administrator role.</p></div> : (
          <div className="table-scroll">
            <table className="admin-users-table evidence-records-table">
              <thead><tr><th>File Name</th><th>Owner</th><th>Upload Date</th><th>Status</th><th>Access</th><th>Action</th></tr></thead>
              <tbody>{visibleEvidence.map((item) => {
                const file = item.file || {};
                const investigation = item.investigation || {};
                return <tr key={file.id}>
                  <td><strong>{file.original_filename || "Uploaded evidence"}</strong></td>
                  <td>{item.uploaded_by?.full_name || "You"}</td>
                  <td>{file.uploaded_at ? new Date(file.uploaded_at).toLocaleString() : "N/A"}</td>
                  <td>{investigation.status || "unknown"}</td>
                  <td>{item.is_owner === false ? "Shared by owner" : "Owner"}</td>
                  <td><button type="button" className="small-action" disabled={!item.analysis} onClick={() => onViewEvidence?.(item)}>View Analysis</button></td>
                </tr>;
              })}</tbody>
            </table>
          </div>
        )}
        {history.length > 0 && <div className="table-pagination"><span>{accessibleEvidence.length} records · Page {Math.min(evidencePage, evidencePageCount)} of {evidencePageCount}</span><div><button type="button" className="small-action" disabled={evidencePage <= 1} onClick={() => setEvidencePage((page) => Math.max(1, page - 1))}>Previous</button><button type="button" className="small-action" disabled={evidencePage >= evidencePageCount} onClick={() => setEvidencePage((page) => Math.min(evidencePageCount, page + 1))}>Next</button></div></div>}
      </div>

      <div className="section-card">
        <div className="admin-heading">
          <div>
            <h2><i className="fa-solid fa-robot" /> Agent Execution Control</h2>
            <p>Enable or disable agents for future investigations. Changes are saved on the server and apply to new analyses.</p>
          </div>
          <button className="secondary-btn" type="button" onClick={refreshAgents} disabled={agentsLoading}>Refresh agents</button>
        </div>
        {agentsLoading ? <p>Loading agent settings...</p> : (
          <div className="agent-admin-list">
            {agents.map((agent) => (
              <div className="role-explainer agent-admin-row" key={agent.key}>
                <div><strong>{agent.name}</strong><p>{agent.description}</p>{agent.required && <small>Required to create the final report</small>}</div>
                <button type="button" className={agent.enabled ? "small-action" : "small-action danger-action"}
                  disabled={agent.required || savingAgentKey === agent.key}
                  onClick={() => toggleAgent(agent)}
                  aria-pressed={agent.enabled}>
                  {savingAgentKey === agent.key ? "Saving..." : agent.required ? "Required · Enabled" : agent.enabled ? "Enabled — Disable" : "Disabled — Enable"}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="role-explainer-grid">
          <div className="role-explainer">
            <strong>Normal User</strong>
            <p>Uploads their own evidence and views only their own files, investigations and reports.</p>
          </div>
          <div className="role-explainer">
            <strong>Test Analyst</strong>
            <p>Can review only evidence that its owner has explicitly shared with the Test Analyst role.</p>
          </div>
          <div className="role-explainer">
            <strong>Administrator</strong>
            <p>Manages accounts and agents. Evidence is visible only when its owner grants Administrator viewing access.</p>
          </div>
        </div>

        {error && <div className="error-msg">{error}</div>}
        {loading ? <p>Loading user accounts...</p> : (
          <div className="table-scroll">
            <table className="admin-users-table">
              <thead><tr><th>User</th><th>Email</th><th>Role</th><th>Status</th><th>Account Access</th></tr></thead>
              <tbody>
                {users.map((user) => (
                  <tr key={user.id}>
                    <td>{user.full_name}{user.id === currentUser?.id ? " (You)" : ""}</td>
                    <td>{user.email}</td>
                    <td>
                      <span className={`role-pill ${user.role}`}>
                        {ROLE_LABELS[user.role] || user.role}
                      </span>
                    </td>
                    <td>
                      <span className={user.is_active ? "status-active" : "status-inactive"}>
                        {user.is_active ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td className="admin-actions">
                      <select
                        aria-label={`Role for ${user.full_name}`}
                        value={user.role}
                        disabled={user.id === currentUser?.id || savingUserId === user.id}
                        onChange={(event) => changeRole(user, event.target.value)}
                      >
                        <option value="user">Normal User</option>
                        <option value="analyst">Test Analyst</option>
                        <option value="admin">Administrator</option>
                      </select>
                      <button
                        className="small-action danger-action"
                        onClick={() => changeStatus(user)}
                        disabled={user.id === currentUser?.id || savingUserId === user.id}
                      >
                        {user.is_active ? "Deactivate" : "Activate"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="admin-footnote">
          New registrations are always created as Normal Users. Users cannot select or request a privileged role during registration. Only an administrator can assign Test Analyst or Administrator access.
        </p>
      </div>
    </section>
  );
}
