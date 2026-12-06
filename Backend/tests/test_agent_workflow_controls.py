import unittest
from unittest.mock import patch

from app.agents import nodes
from app.agents.workflow import AGENT_NODES, build_investigation_workflow


class AgentWorkflowControlTests(unittest.TestCase):
    def setUp(self):
        self.ai_patcher = patch.object(
            nodes,
            "ask_local_ai",
            return_value=("AI disabled during workflow control test.", False),
        )
        self.ai_patcher.start()

    def tearDown(self):
        self.ai_patcher.stop()

    def test_all_agents_run_by_default(self):
        state = build_investigation_workflow().invoke({
            "events": [{"event_id": "A-1", "username": "alice", "timestamp": "2026-12-01T10:00:00Z"}],
            "agent_outputs": [],
            "agent_status": [],
        })
        self.assertEqual(len(state["agent_outputs"]), len(AGENT_NODES))
        self.assertTrue(state.get("final_report"))

    def test_disabled_agents_are_recorded_and_reconciliation_remains(self):
        state = build_investigation_workflow({"log_analyzer", "threat_indicator_detector"}).invoke({
            "events": [{"event_id": "A-2", "username": "bob", "timestamp": "2026-12-01T10:00:00Z"}],
            "agent_outputs": [],
            "agent_status": [],
        })
        disabled = {item["agent"] for item in state["agent_outputs"] if item["status"] == "disabled"}
        self.assertIn("Evidence Correlation", disabled)
        self.assertIn("Contradiction Detector", disabled)
        self.assertIn("Timeline Reconstructor", disabled)
        self.assertTrue(state.get("final_report"))
        self.assertEqual(state["final_report"]["total_events"], 1)

    def test_reconciler_cannot_be_disabled(self):
        state = build_investigation_workflow(set()).invoke({
            "events": [{"event_id": "A-3"}],
            "agent_outputs": [],
            "agent_status": [],
        })
        self.assertTrue(state.get("final_report"))
        self.assertEqual(state["agent_outputs"][-1]["agent"], "Evidence Reconciliation")


if __name__ == "__main__":
    unittest.main()
