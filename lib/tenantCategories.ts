// Closes the gap a pure text-search workspace matcher can't: a deal whose
// tenant is "Chipotle" has no word in common with "QSR", but every net
// lease broker knows Chipotle IS a QSR. This is a free, local, no-API
// stand-in for that domain knowledge — a brand -> category lookup (a brand
// can belong to more than one category) plus a category -> alternate
// phrasings map, both covering the same brands/subtypes already used
// elsewhere in this app (DEFAULT_TENANTS, PROPERTY_SUBTYPES in constants.ts).
// Kept as data, not an API call, so there's no per-match cost or latency.

export const TENANT_CATEGORIES: Record<string, string[]> = {
  // Gas station / convenience store
  "7-eleven": ["gas station", "convenience store"], "wawa": ["gas station", "convenience store"],
  "sheetz": ["gas station", "convenience store"], "casey's general stores": ["gas station", "convenience store"],
  "casey's": ["gas station", "convenience store"], "circle k": ["gas station", "convenience store"],
  "quiktrip": ["gas station", "convenience store"], "racetrac": ["gas station", "convenience store"],
  "royal farms": ["gas station", "convenience store"], "murphy usa": ["gas station", "convenience store"],
  "speedway": ["gas station", "convenience store"], "love's travel stops": ["gas station", "convenience store"],
  "love's": ["gas station", "convenience store"], "pilot flying j": ["gas station", "convenience store"],
  "pilot": ["gas station", "convenience store"], "flying j": ["gas station", "convenience store"],
  "sunoco": ["gas station"], "thorntons": ["gas station", "convenience store"], "maverik": ["gas station", "convenience store"],
  "kwik trip": ["gas station", "convenience store"], "buc-ee's": ["gas station", "convenience store"],
  "cumberland farms": ["gas station", "convenience store"], "rutter's": ["gas station", "convenience store"],
  "valero": ["gas station"], "shell": ["gas station"], "bp": ["gas station"], "marathon": ["gas station"],
  "chevron": ["gas station"],

  // QSR / fast food
  "mcdonald's": ["qsr"], "chick-fil-a": ["qsr"], "taco bell": ["qsr"], "kfc": ["qsr"], "wendy's": ["qsr"],
  "burger king": ["qsr"], "starbucks": ["qsr", "fast casual"], "dunkin'": ["qsr"], "raising cane's": ["qsr"],
  "whataburger": ["qsr"], "culver's": ["qsr"], "zaxby's": ["qsr"], "bojangles": ["qsr"], "dutch bros": ["qsr"],
  "7 brew": ["qsr"], "scooter's coffee": ["qsr"], "jersey mike's": ["qsr", "fast casual"],
  "jimmy john's": ["qsr", "fast casual"], "subway": ["qsr", "fast casual"], "arby's": ["qsr"], "popeyes": ["qsr"],
  "sonic": ["qsr"], "jack in the box": ["qsr"], "five guys": ["qsr", "fast casual"], "panda express": ["qsr"],
  "wingstop": ["qsr"], "shake shack": ["qsr", "fast casual"], "domino's": ["qsr"], "papa john's": ["qsr"],
  "pizza hut": ["qsr"], "checkers": ["qsr"], "church's chicken": ["qsr"], "firehouse subs": ["qsr", "fast casual"],
  "el pollo loco": ["qsr"], "del taco": ["qsr"], "cook out": ["qsr"], "steak 'n shake": ["qsr"],

  // Fast casual
  "chipotle": ["qsr", "fast casual"], "panera bread": ["fast casual"], "portillo's": ["fast casual", "qsr"],
  "sweetgreen": ["fast casual"], "cava": ["fast casual"], "tropical smoothie cafe": ["fast casual"],
  "smoothie king": ["fast casual"], "freddy's frozen custard & steakburgers": ["fast casual"],

  // Casual dining
  "applebee's": ["casual dining"], "chili's": ["casual dining"], "texas roadhouse": ["casual dining"],
  "longhorn steakhouse": ["casual dining"], "olive garden": ["casual dining"], "outback steakhouse": ["casual dining"],
  "cracker barrel": ["casual dining"], "denny's": ["casual dining"], "ihop": ["casual dining"],
  "first watch": ["casual dining"], "buffalo wild wings": ["casual dining"], "dave & buster's": ["casual dining", "entertainment"],
  "golden corral": ["casual dining"], "ruth's chris": ["casual dining"], "bj's restaurant & brewhouse": ["casual dining"],
  "cheddar's scratch kitchen": ["casual dining"], "logan's roadhouse": ["casual dining"],

  // Discount / value retail
  "dollar general": ["discount retail"], "dollar tree": ["discount retail"], "family dollar": ["discount retail"],
  "five below": ["discount retail"], "ollie's bargain outlet": ["discount retail"], "ross dress for less": ["discount retail"],
  "ross": ["discount retail"], "tj maxx": ["discount retail"], "marshalls": ["discount retail"],
  "burlington": ["discount retail"], "big lots": ["discount retail"], "nordstrom rack": ["discount retail"],
  "rent-a-center": ["discount retail"], "aaron's": ["discount retail"], "at home": ["discount retail"],

  // Grocery
  "grocery outlet": ["grocery"], "aldi": ["grocery"], "lidl": ["grocery"], "trader joe's": ["grocery"],
  "whole foods": ["grocery"], "publix": ["grocery"], "kroger": ["grocery"], "h-e-b": ["grocery"],
  "albertsons": ["grocery"], "safeway": ["grocery"], "food lion": ["grocery"], "giant": ["grocery"],
  "wegmans": ["grocery"], "sprouts farmers market": ["grocery"], "winn-dixie": ["grocery"], "meijer": ["grocery"],

  // Auto parts
  "autozone": ["auto parts"], "o'reilly auto parts": ["auto parts"], "advance auto parts": ["auto parts"],
  "napa auto parts": ["auto parts"], "pep boys": ["auto parts", "automotive"],

  // Automotive service / tire / oil change
  "discount tire": ["automotive"], "mavis tire": ["automotive"], "mavis": ["automotive"],
  "firestone complete auto care": ["automotive"], "firestone": ["automotive"], "goodyear": ["automotive"],
  "les schwab": ["automotive"], "belle tire": ["automotive"], "big o tires": ["automotive"],
  "take 5 oil change": ["automotive"], "jiffy lube": ["automotive"], "valvoline": ["automotive"],
  "meineke": ["automotive"], "monro": ["automotive"],

  // Car wash
  "mister car wash": ["car wash"], "tidal wave auto spa": ["car wash"], "super star car wash": ["car wash"],
  "club car wash": ["car wash"], "tommy's express": ["car wash"], "quick quack car wash": ["car wash"],
  "whitewater express": ["car wash"],

  // Fitness
  "planet fitness": ["fitness"], "la fitness": ["fitness"], "anytime fitness": ["fitness"],
  "crunch fitness": ["fitness"], "eos fitness": ["fitness"], "orangetheory fitness": ["fitness"],
  "orangetheory": ["fitness"], "workout anytime": ["fitness"],

  // Drug store
  "cvs": ["drug store"], "walgreens": ["drug store"], "rite aid": ["drug store"],

  // Medical office / healthcare
  "fresenius": ["medical office"], "davita": ["medical office"], "aspen dental": ["medical office"],
  "concentra": ["medical office"], "ati physical therapy": ["medical office"], "hca healthcare": ["medical office"],
  "medexpress": ["medical office"], "american family care": ["medical office"],

  // Home improvement
  "home depot": ["home improvement"], "lowe's": ["home improvement"], "tractor supply": ["home improvement"],
  "floor & decor": ["home improvement"], "harbor freight": ["home improvement"], "sherwin-williams": ["home improvement"],
  "ferguson": ["home improvement"], "builders firstsource": ["home improvement"], "beacon building products": ["home improvement"],
  "ace hardware": ["home improvement"], "menards": ["home improvement"],

  // Bank
  "chase": ["bank"], "bank of america": ["bank"], "wells fargo": ["bank"], "pnc": ["bank"], "u.s. bank": ["bank"],
  "truist": ["bank"], "fifth third bank": ["bank"], "regions bank": ["bank"], "citizens bank": ["bank"],
  "citizens": ["bank"], "huntington bank": ["bank"], "keybank": ["bank"], "m&t bank": ["bank"],
  "first citizens bank": ["bank"], "first citizens": ["bank"], "comerica": ["bank"], "first horizon": ["bank"],
  "td bank": ["bank"], "santander": ["bank"], "capital one": ["bank"], "navy federal credit union": ["bank"],

  // Outdoor / sporting goods
  "camping world": ["sporting goods"], "bass pro shops": ["sporting goods"], "cabela's": ["sporting goods"],
  "academy sports + outdoors": ["sporting goods"], "academy sports": ["sporting goods"],
  "dick's sporting goods": ["sporting goods"], "rural king": ["sporting goods", "home improvement"],

  // Equipment rental / industrial supply
  "united rentals": ["equipment rental"], "sunbelt rentals": ["equipment rental"], "herc rentals": ["equipment rental"],
  "u-haul": ["equipment rental"], "penske": ["equipment rental"], "ryder": ["equipment rental"],
  "grainger": ["equipment rental"], "fastenal": ["equipment rental"],

  // Entertainment
  "amc theatres": ["entertainment"], "amc": ["entertainment"], "regal": ["entertainment"], "cinemark": ["entertainment"],
  "bowlero": ["entertainment"], "topgolf": ["entertainment"], "main event": ["entertainment"],

  // Furniture
  "ashley furniture": ["furniture"], "rooms to go": ["furniture"], "mattress firm": ["furniture"],
  "bob's discount furniture": ["furniture"], "raymour & flanigan": ["furniture"], "arhaus": ["furniture"],
  "ethan allen": ["furniture"], "havertys": ["furniture"], "sleep number": ["furniture"],

  // Cellular / telecom
  "verizon": ["cellular"], "at&t": ["cellular"], "t-mobile": ["cellular"], "comcast": ["cellular"], "spectrum": ["cellular"],

  // Electronics
  "best buy": ["electronics"],

  // Auto sales / rental
  "carmax": ["auto sales"], "carvana": ["auto sales"], "enterprise rent-a-car": ["auto sales"],
  "hertz": ["auto sales"], "avis": ["auto sales"],

  // Shipping / logistics
  "fedex": ["shipping"], "ups": ["shipping"], "dhl": ["shipping"],

  // Pet
  "petsmart": ["pet"], "petco": ["pet"], "chewy": ["pet"],

  // Beauty
  "ulta beauty": ["beauty"], "sally beauty": ["beauty"], "sephora": ["beauty"],
};

// Alternate phrasings for each category — lets "fast food" find QSR
// tenants, "pharmacy" find Drug Store tenants, etc. Keys match the
// category strings used above and in PROPERTY_SUBTYPES (lowercased).
export const CATEGORY_SYNONYMS: Record<string, string[]> = {
  "qsr": ["fast food", "quick service", "quick service restaurant", "drive thru", "drive-through", "drive through"],
  "fast casual": ["fast-casual"],
  "casual dining": ["sit down", "sit-down", "family dining", "full service restaurant"],
  "gas station": ["fuel", "gas", "filling station", "petrol"],
  "convenience store": ["c-store", "cstore", "corner store"],
  "drug store": ["drugstore", "pharmacy"],
  "auto parts": ["autoparts", "parts store"],
  "automotive": ["auto service", "auto repair", "tire shop", "oil change", "car service"],
  "car wash": ["carwash"],
  "medical office": ["medical", "healthcare", "health care", "clinic", "urgent care", "dental", "dentist"],
  "bank": ["banking", "financial institution", "credit union"],
  "grocery": ["supermarket", "grocer"],
  "home improvement": ["hardware store", "building supply", "building materials"],
  "discount retail": ["dollar store", "off-price", "value retail"],
  "fitness": ["gym", "health club"],
  "sporting goods": ["outdoor retail", "sports store"],
  "equipment rental": ["rental equipment", "tool rental"],
  "entertainment": ["theater", "theatre", "cinema", "movie theater"],
  "furniture": ["home furnishings"],
  "cellular": ["wireless", "phone store", "telecom"],
  "electronics": ["consumer electronics"],
  "auto sales": ["car dealership", "used cars", "car rental"],
  "shipping": ["logistics", "parcel", "package delivery"],
  "pet": ["pet store", "pet supplies"],
  "beauty": ["cosmetics", "salon"],
  "early education": ["daycare", "childcare", "preschool"],
};
