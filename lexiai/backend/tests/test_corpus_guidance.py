from types import SimpleNamespace
from unittest.mock import MagicMock

from app.ai import corpus_guidance, rag_service as rag


def test_contract_hints_reach_nvidia_without_changing_sources(monkeypatch):
    db = MagicMock()
    db.get.return_value = SimpleNamespace(
        corpus_type="CUAD_CONTRACT",
        extracted_text="License grant rights licensee software licensor agreement",
    )
    chunk = dict(corpus_id="c1", title="Agreement", court="", year="",
                 filename="license.txt", excerpt="The licensor grants a license.")
    monkeypatch.setattr(rag.settings, "AI_PROVIDER", "nvidia")
    monkeypatch.setattr(rag, "_ensure_user_documents_indexed", MagicMock())
    monkeypatch.setattr(rag, "retrieve_relevant_chunks", MagicMock(return_value=[]))
    monkeypatch.setattr(rag, "retrieve_public_corpus_chunks", MagicMock(return_value=[chunk]))
    client = MagicMock()
    create = client.chat.completions.create
    create.return_value.choices[0].message.content = "A license is granted."
    monkeypatch.setattr(rag.nvidia_provider, "get_nvidia_client", lambda: client)
    args = dict(db=db, user_id="1", question="What license is granted?")
    rag.answer_legal_query(**args, include_public_corpus=False)
    db.get.assert_not_called()
    _, sources, _ = rag.answer_legal_query(**args, include_public_corpus=True)
    prompt = create.call_args.kwargs["messages"][-1]["content"]
    assert "License Grant" in prompt and "never cite as evidence" in prompt
    assert sources[0]["excerpt"] == chunk["excerpt"]


def test_judgment_disagreement_never_exposes_prediction(monkeypatch):
    db = MagicMock()
    text = "The court considered the appeal."
    label, = corpus_guidance.predict("explanations", text)
    doc = SimpleNamespace(corpus_type="INDIAN_SUPREME_COURT", extracted_text=text,
                          verdict_or_outcome=label)
    db.get.return_value = doc
    chunk = {"corpus_id": "case"}
    assert not corpus_guidance.guidance(db, chunk)
    doc.verdict_or_outcome = "Rejected" if label == "Accepted" else "Accepted"
    hint = corpus_guidance.guidance(db, chunk)
    assert "Check the disposition" in hint and label not in hint
    monkeypatch.setattr(corpus_guidance, "_load", MagicMock(side_effect=FileNotFoundError))
    assert not corpus_guidance.guidance(db, chunk)
