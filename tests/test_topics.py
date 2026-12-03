"""Page topics (app/topics.py): real Target and Walmart pages from the Baby data. No database needed."""
from app.topics import Topic, clean_heading, facet_topic, page_topic

SITES = {"target", "walmart"}


def page(h1="", facets=(), filtered=False, filter_type=None, filter_value=None, collection_key="c1"):
    return {"collection_key": collection_key, "is_filtered": filtered, "filter_type": filter_type,
            "filter_value": filter_value, "h1": h1, "facets": list(facets)}


def topic(p, node):
    return page_topic(p, node, SITES)


def test_headings_lose_retailer_tails():
    assert clean_heading("Pampers : Disposable Diapers") == "Pampers"
    assert clean_heading("Rear Facing Car Seats for Baby Safety") == "Rear Facing Car Seats"
    assert clean_heading("Overnight Diapers in Diapering") == "Overnight Diapers"
    assert clean_heading("Evenflo Strollers Travel Systems & More") == "Evenflo Strollers Travel Systems"
    assert clean_heading("Car Seats Clearance, Discounts & Rollbacks") == "Car Seats Clearance"


def test_the_collection_page_is_about_the_node():
    assert topic(page("Disposable Diapers"), "Disposable Diapers") is None
    assert topic(page("Car Seats"), "Car Seats") is None
    assert topic(page("All Baby Strollers"), "Strollers") is None
    assert topic(page("Baby Bath Tubs"), "Baby Bathtubs") is None        # "Bath Tubs" vs "Bathtubs"


def test_brand_filter_meets_walmart_brand_page():
    target = topic(page("Graco : Car Seats", [("brand", "Graco")], True, "brand", "Graco"), "Car Seats")
    walmart = topic(page("All Graco Car Seats", [("brand", "Graco")]), "Car Seats")
    assert target == walmart == Topic("graco", "Graco", "brand")


def test_brand_names_are_normalised():
    assert facet_topic("brand", "The Honest Company").key == facet_topic("brand", "Honest").key == "honest"
    assert facet_topic("brand", "Parent's Choice").key == "parent choice"


def test_sizes_match_across_wording_and_facet_type():
    target = topic(page("Size 5 (Over 27 Lbs) : Disposable Diapers", [("size", "size 5 over 27 lbs")], True,
                        "size", "size 5 over 27 lbs"), "Disposable Diapers")
    walmart = topic(page("Size 5 Diapers", [("size", "Size 5")]), "Disposable Diapers")
    assert target.key == walmart.key == "size 5"
    newborn_t = topic(page("Newborn (up to 10 Lbs) : Disposable Diapers", [("size", "newborn up to 10 lbs")], True,
                           "size", "newborn up to 10 lbs"), "Disposable Diapers")
    newborn_w = topic(page("Newborn Diapers for Gentle Baby Care", [("age_stage", "Newborn")]), "Disposable Diapers")
    assert newborn_t.key == newborn_w.key == "newborn"


def test_type_filter_meets_a_page_of_its_own():
    target = topic(page("Disposable Overnight Diapers : Disposable Diapers", [], True, "type",
                        "Disposable Overnight Diapers"), "Disposable Diapers")
    walmart = topic(page("Overnight Diapers in Diapering"), "Disposable Diapers")
    assert target.key == walmart.key == "overnight"
    assert target.facet_type == "type" and walmart.facet_type is None


def test_a_product_line_is_not_the_brand_page():
    swaddlers = topic(page("Pampers Swaddlers Baby Diapers in Various Sizes", [("brand", "Pampers")]),
                      "Disposable Diapers")
    assert swaddlers == Topic("pamper swaddler", "Pampers Swaddlers", None)


def test_pages_with_several_filters_go_with_the_node():
    p = page("Size 5 Diapers", [("brand", "Pampers"), ("size", "Size 5")], True, "brand", "Pampers")
    assert topic(p, "Disposable Diapers") is None
    rated = page("Car Seats", [("rating", "4 stars & up")], True, "rating", "4 stars & up")
    assert topic(rated, "Car Seats") is None


def test_pages_without_mapper_data_keep_the_old_behaviour():
    assert topic(page("Ninja Air Fryers", collection_key=None), "Air Fryers") is None


def test_parent_words_do_not_make_a_topic():
    booster = page("Car Booster Seats")
    assert topic(booster, "Booster Seats") is not None                  # without its parent: "Car"
    assert page_topic(booster, "Booster Seats", SITES, ["Car Seats"]) is None
    graco = page("Graco Car Booster Seats", [("brand", "Graco")])
    assert page_topic(graco, "Booster Seats", SITES, ["Car Seats"]) == Topic("graco", "Graco", "brand")


def test_labels_keep_the_page_wording():
    p = page("3-in-1 Convertible : All-in-One Car Seats", [], True, "type", "3-in-1 Convertible")
    assert topic(p, "All-in-One Car Seats").label == "3-in-1 Convertible"
    assert topic(page("Evenflo Strollers Travel Systems & More"), "Strollers").label == "Evenflo Travel Systems"


def test_age_ranges_match_across_wording():
    assert facet_topic("age_stage", "0 to 3 Months").key == facet_topic("age_stage", "0-3 Months").key
