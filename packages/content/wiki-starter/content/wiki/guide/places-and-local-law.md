---
title: Places and their law
tags:
- guide
- compact
- places
related:
- guide:offices
- guide:getting-around
---
# Places and their law {#places-and-local-law}

Every place in the realm sits inside a **locality**: a street, a town, a
district. Localities nest, a street inside a town inside a region, and the
nesting decides whose law covers the ground you stand on.

## The locality tree {#the-locality-tree}

The localities are kept as one tree under `/address`. A locality's address
*is* its place in the tree: Market Street is `/address/market-street`, B
Street in Saxonberg is `/address/saxonberg/b-street`. A room names the
locality it's in, and a new locality covers its ground the moment it's
drawn.

One office keeps the tree: the **Surveyor General**, appointed by the Prime
Minister. Only the Surveyor General adds, moves or redraws a locality, and
only according to how the realm is actually laid out. While the office is
vacant, those duties are the Prime Minister's.

## Local law {#local-law}

A few of the Compact's dials may be set **for a place**, inside a range the
law allows. The first is the **sales tax**: a sale pays the rate in force
where it's made. That's the nearest locality's own rate, if it has one, and
otherwise the realm's.

- `government` ends with a **Local law here** line wherever a value differs
  from the realm's, naming the locality that set it.
- On ground the Compact governs, the Minister of Finance sets a place's rate
  with `treasury set … --at <place>`. A place with a government of its own
  sets its own by its own law.

See `help government`, `help treasury`.
