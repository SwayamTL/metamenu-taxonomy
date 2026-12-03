"""Page topics: what a page is about within the node it is labelled with, so pages line up across sites.

A node's pages are rarely one page. Target files "Pampers" as a brand filter of Disposable Diapers
(/c/disposable-diapers…/pampers/…), Walmart gives "Size 5 diapers" a page of its own, and both sites keep many
filter variants that earn nothing. The page-level table compares them topic by topic:

  topic None   the page is about the node itself (its collection page, or a page with several filters)
  topic key    the page is about one thing inside the node: a facet value ("pampers", "size 5", "newborn") or
               the words its heading adds to the node's name ("overnight" in "Overnight Diapers in Diapering")

Keys ignore the facet type, so Target's size filter "Newborn (up to 10 lbs)" meets Walmart's "Newborn Diapers"
page (an age_stage facet). Only pages with mapper data (pages.collection_key, the Baby build) get topics; Kitchen
pages all count as the node's own page, as before.
"""
from __future__ import annotations

import re
from dataclasses import dataclass

# Facets that never make a topic of their own (a "4 stars & up" or "under $25" filter page goes with the node).
IGNORED_FACETS = {"rating", "price"}

# Words that never name a topic: retailer filler around a heading ("All …", "… & More").
STOP_WORDS = {"a", "all", "and", "baby", "by", "for", "in", "of", "the", "to", "with", "more", "shop"}

TOKEN = re.compile(r"[A-Za-z0-9]+(?:'[A-Za-z]+)?")
SIZE = re.compile(r"\bsize\s*(\d+)\b", re.I)
BRAND_EDGES = re.compile(r"^the\s+|\s+(company|co|inc|brands?)$", re.I)


@dataclass(frozen=True)
class Topic:
    key: str                  # what pages are matched on, across sites ("pampers", "size 5")
    label: str                # how the row names it ("Pampers", "Size 5")
    facet_type: str | None    # brand, size, age_stage, type…; None = a page of its own with no facet


def norm(token: str) -> str:
    """Lower case, no possessive, simple singular: "Parent's" -> "parent", "Seats" -> "seat", "Babies" -> "baby"."""
    t = token.lower()
    t = re.sub(r"'s?$", "", t)
    if len(t) > 3 and t.endswith("ies"):
        return t[:-3] + "y"
    if len(t) > 3 and t.endswith("s") and not t.endswith("ss"):
        return t[:-1]
    return t


def node_words(name: str) -> set[str]:
    """A node name's words, singular, plus each adjacent pair run together ("Bath Tubs" also gives "bathtub")."""
    toks = [norm(t) for t in TOKEN.findall(name)]
    return set(toks) | {a + b for a, b in zip(toks, toks[1:])}


def clean_heading(text: str) -> str:
    """The part of a heading that names the page: Target's "Pampers : Disposable Diapers" -> "Pampers";
    Walmart's "Car Seats for Baby Safety", "Overnight Diapers in Diapering", "Strollers & More" lose their tails."""
    t = text.split(" : ")[0]
    t = re.sub(r",.*$", "", t)
    t = re.sub(r"\s+(for|in)\s+.*$", "", t, flags=re.I)
    t = re.sub(r"\s*(&|and)\s+more\s*$", "", t, flags=re.I)
    return t.strip()


def _kept(text: str, words: set[str], site_words: set[str]) -> list[re.Match]:
    """The tokens of `text` that are not the node's name, a site's name or filler."""
    toks = list(TOKEN.finditer(text))
    drop = words | site_words | STOP_WORDS
    keep, i = [], 0
    while i < len(toks):
        # "Bath Tubs" in a heading against a node called "Bathtubs"
        if i + 1 < len(toks) and norm(toks[i].group()) + norm(toks[i + 1].group()) in words:
            i += 2
            continue
        if norm(toks[i].group()) not in drop:
            keep.append(toks[i])
        i += 1
    return keep


def residual(text: str, words: set[str], site_words: set[str]) -> list[str]:
    """The words of `text` (original case) that are not the node's name, a site's name or filler."""
    return [t.group() for t in _kept(text, words, site_words)]


def topic_label(text: str, words: set[str], site_words: set[str]) -> str:
    """The kept words as the text writes them ("3-in-1 Convertible", not "3 1 Convertible"), unless a node word
    sits between them ("Evenflo Strollers Travel Systems" -> "Evenflo Travel Systems")."""
    keep = _kept(text, words, site_words)
    if not keep:
        return ""
    span = text[keep[0].start():keep[-1].end()]
    if any(n not in STOP_WORDS and (n in words or n in site_words) for n in map(norm, TOKEN.findall(span))):
        return " ".join(t.group() for t in keep)
    return span


def facet_topic(facet_type: str, value: str) -> Topic:
    if facet_type in ("size", "age_stage"):
        m = SIZE.search(value)
        if m:
            return Topic(f"size {m.group(1)}", f"Size {m.group(1)}", facet_type)
        for word in ("preemie", "newborn"):
            if word in value.lower():
                return Topic(word, word.capitalize(), facet_type)
    label = value.strip()
    if facet_type == "brand":
        label = BRAND_EDGES.sub("", label).strip() or label
    key = " ".join(n for n in (norm(t) for t in TOKEN.findall(label)) if n not in STOP_WORDS)
    return Topic(key or label.lower(), label, facet_type)


def page_topic(page: dict, node_name: str, site_words: set[str], ancestors: list[str] = ()) -> Topic | None:
    """The topic of one page within its node. `page` has collection_key, is_filtered, filter_type, filter_value,
    h1 (first heading) and facets [(type, value)]. `ancestors`: the node's parents' names (not the root), whose words
    don't make a topic either: Walmart's "Car Booster Seats" is its Booster Seats page (under Car Seats).
    None = the page is about the node itself."""
    if page.get("collection_key") is None:
        return None
    words = node_words(node_name).union(*(node_words(a) for a in ancestors))
    facets = [(t, v) for t, v in page.get("facets") or [] if t not in IGNORED_FACETS]
    if page.get("is_filtered"):
        if len(facets) == 1:
            return facet_topic(*facets[0])
        if not facets and page.get("filter_value") and page.get("filter_type") not in IGNORED_FACETS:           # a type filter: "Disposable Overnight Diapers"
            rest = residual(page["filter_value"], words, site_words)
            if rest:
                return Topic(" ".join(norm(t) for t in rest), topic_label(page["filter_value"], words, site_words),
                             page.get("filter_type") or "type")
        return None                                            # several filters at once: goes with the node
    heading = clean_heading(page.get("h1") or "")
    rest = residual(heading, words, site_words)
    if not rest:
        return None
    key = " ".join(norm(t) for t in rest)
    if len(facets) == 1:
        ft = facet_topic(*facets[0])
        if ft.key == key:                                      # "All Graco Car Seats": the Graco page
            return ft
    return Topic(key, topic_label(heading, words, site_words), None)  # "Pampers Swaddlers": a page of its own
