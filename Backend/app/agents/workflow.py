from langgraph.graph import StateGraph, START, END

from .state import InvestigationState
from .nodes import (
    log_analyzer,
    evidence_correlator,
    contradiction_detector,
    threat_indicator_detector,
    timeline_reconstructor,
    evidence_reconciler,
)

AGENT_NODES = [
    ("log_analyzer", "Log Analyzer", log_analyzer, "analyzed_events", lambda s: s.get("events", [])),
    ("evidence_correlator", "Evidence Correlation", evidence_correlator, "correlations", lambda s: []),
    ("contradiction_detector", "Contradiction Detector", contradiction_detector, "contradictions", lambda s: []),
    ("threat_indicator_detector", "Malware & Ransomware Indicator Detector", threat_indicator_detector, "threat_findings", lambda s: []),
    ("timeline_reconstructor", "Timeline Reconstructor", timeline_reconstructor, "timeline", lambda s: []),
    ("evidence_reconciler", "Evidence Reconciliation", evidence_reconciler, "final_report", lambda s: {}),
]


def build_investigation_workflow(enabled_agents=None):
    """Build a per-run workflow using the administrator's persisted agent switches."""
    enabled = set(enabled_agents) if enabled_agents is not None else {item[0] for item in AGENT_NODES}
    # Evidence Reconciliation is required to produce a consistent final report.
    enabled.add("evidence_reconciler")
    graph = StateGraph(InvestigationState)

    for node_key, agent_name, function, output_key, empty_value in AGENT_NODES:
        if node_key in enabled:
            graph.add_node(node_key, function)
        else:
            def disabled_node(state, name=agent_name, key=output_key, fallback=empty_value):
                outputs = list(state.get("agent_outputs", []))
                statuses = list(state.get("agent_status", []))
                outputs.append({"agent": name, "status": "disabled", "execution_time_ms": 0, "result": {"message": "Disabled by administrator for this analysis."}})
                statuses.append({"agent": name, "status": "disabled", "execution_time_ms": 0})
                update = {"agent_outputs": outputs, "agent_status": statuses}
                if key == "analyzed_events":
                    update[key] = state.get("events", [])
                elif key == "threat_findings":
                    update["threat_findings"] = []
                    update["security_findings"] = []
                else:
                    update[key] = fallback(state)
                return update
            graph.add_node(node_key, disabled_node)

    graph.add_edge(START, AGENT_NODES[0][0])
    for previous, current in zip(AGENT_NODES, AGENT_NODES[1:]):
        graph.add_edge(previous[0], current[0])
    graph.add_edge(AGENT_NODES[-1][0], END)
    return graph.compile()


investigation_workflow = build_investigation_workflow()
