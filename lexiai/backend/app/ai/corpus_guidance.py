"""Local TF-IDF and linear SVM inference for retrieved public records only."""
import logging
import re
from collections import Counter
from functools import lru_cache
from pathlib import Path

import numpy as np

from app.models.corpus import PublicCorpusDocument

logger = logging.getLogger(__name__)


@lru_cache(maxsize=2)
def _load(name):
    path = Path(__file__).with_name("weights") / f"{name}.npz"
    with np.load(path, allow_pickle=False) as data:
        vocabulary = {word: i for i, word in enumerate(data["words"].tolist())}
        return vocabulary, data["idf"], data["weights"], data["bias"], data["labels"]


def predict(name, text):
    # Match TfidfVectorizer's default tokenizer, sublinear_tf and L2 normalization.
    vocab, idf, weights, bias, labels = _load(name)
    counts = Counter(vocab[w] for w in re.findall(r"\b\w\w+\b", text.lower()) if w in vocab)
    if not counts:
        return []
    indices = list(counts)
    vector = (1 + np.log(list(counts.values()))) * idf[indices]
    scores = weights[:, indices] @ (vector / np.linalg.norm(vector)) + bias
    if name == "explanations":
        return [str(labels[int(scores[0] > 0)])]
    return [str(labels[i]) for i in np.argsort(-scores) if scores[i] > 0]


def guidance(db, chunk):
    if not chunk.get("corpus_id"):
        return ""
    try:
        doc = db.get(PublicCorpusDocument, chunk["corpus_id"])
        if not doc or not doc.extracted_text:
            return ""
        if doc.corpus_type == "CUAD_CONTRACT":
            labels = predict("clauses", doc.extracted_text)
            if labels:
                return ("[ML review hints only, never cite as evidence. Verify in the excerpt "
                        "before mentioning any clause] " + ", ".join(labels[:5]))
        elif doc.corpus_type == "INDIAN_SUPREME_COURT" and doc.verdict_or_outcome in ("Accepted", "Rejected"):
            result = predict("explanations", doc.extracted_text)
            if result and result[0] != doc.verdict_or_outcome:
                return ("[ML review hint only. Check the disposition against the quoted text. "
                        "Do not infer or predict an outcome.]")
    except (OSError, ValueError, KeyError, IndexError):
        logger.warning("Local classifier unavailable. Using retrieved evidence alone.", exc_info=True)
    return ""
