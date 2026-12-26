"""Compiled LangGraph StateGraph workflow for ResolveAI."""

from typing import Any, Dict, Optional

from langgraph.graph import END, START, StateGraph

from app.agents.nodes import (
    TicketAgentState,
    classify_issue_node,
    evaluate_info_sufficiency_node,
    finalize_response_node,
    generate_resolution_node,
    receive_ticket_node,
    request_human_approval_node,
    retrieve_knowledge_node,
)


def _route_after_resolution(state: TicketAgentState) -> str:
    if state.get("requires_human_approval"):
        return "request_human_approval"
    return "finalize_response"


def build_ticket_workflow():
    graph = StateGraph(TicketAgentState)

    graph.add_node("receive_ticket", receive_ticket_node)
    graph.add_node("classify_issue", classify_issue_node)
    graph.add_node("retrieve_knowledge", retrieve_knowledge_node)
    graph.add_node("evaluate_info_sufficiency", evaluate_info_sufficiency_node)
    graph.add_node("generate_resolution", generate_resolution_node)
    graph.add_node("request_human_approval", request_human_approval_node)
    graph.add_node("finalize_response", finalize_response_node)

    graph.add_edge(START, "receive_ticket")
    graph.add_edge("receive_ticket", "classify_issue")
    graph.add_edge("classify_issue", "retrieve_knowledge")
    graph.add_edge("retrieve_knowledge", "evaluate_info_sufficiency")
    graph.add_edge("evaluate_info_sufficiency", "generate_resolution")
    graph.add_conditional_edges(
        "generate_resolution",
        _route_after_resolution,
        {
            "request_human_approval": "request_human_approval",
            "finalize_response": "finalize_response",
        },
    )
    graph.add_edge("request_human_approval", "finalize_response")
    graph.add_edge("finalize_response", END)

    return graph.compile()


_compiled_workflow = None


def get_ticket_workflow():
    global _compiled_workflow
    if _compiled_workflow is None:
        _compiled_workflow = build_ticket_workflow()
    return _compiled_workflow


def run_ticket_agent(
    ticket_number: str,
    subject: str,
    description: str,
    hinted_category: str = "General",
    explicit_order_id: Optional[str] = None,
    ticket_id: Optional[int] = None,
    force_fallback: bool = False,
) -> Dict[str, Any]:
    workflow = get_ticket_workflow()
    initial_state: TicketAgentState = {
        "ticket_id": ticket_id,
        "ticket_number": ticket_number,
        "subject": subject,
        "description": description,
        "hinted_category": hinted_category,
        "explicit_order_id": explicit_order_id,
        "force_fallback": force_fallback,
        "workflow_trace": [],
    }
    result = workflow.invoke(initial_state)
    return result["final_response"]
