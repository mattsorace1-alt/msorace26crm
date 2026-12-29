export const DEAL_STAGES = [
  "Selling Soon",
  "BOV/Proposal",
  "Listed - On Market",
  "Negotiating LOI",
  "Negotiating PSA",
  "Under Contract",
  "Under Contract - Non-Refundable",
];

export const DEAL_TYPES = ["NNN Sale", "Sale-Leaseback", "Acquisition", "Ground Lease"];

export const DEAL_SIDES = ["Buyer", "Seller", "Dual"];

export const LEASE_TYPES = ["NNN", "Ground Lease", "NN"];

export const LEASE_ESCALATION_OPTIONS = [
  "1% Annually", "1.5% Annually", "2% Annually", "2.5% Annually", "3% Annually", "4% Annually",
  "CPI-Based",
  "3% Every 5 Years", "5% Every 5 Years", "5% Every 5 Years Beginning Year 5", "5% Every 5 Years Beginning Year 10",
  "7.5% Every 5 Years", "8% Every 5 Years", "10% Every 5 Years", "10% Every 10 Years",
  "5% In Options", "10% In Options",
  "Percentage Rent",
  "Flat",
];

export const LEASE_RENEWAL_OPTIONS = [
  "None",
  "1x5", "2x5", "3x5", "4x5", "5x5", "6x5", "7x5", "8x5", "9x5",
  "1x10", "2x10", "3x10",
  "50x1",
];

export const TASK_PRIORITIES = ["Low", "Medium", "High"];

// Seed lists — the effective option list is always:
// seed defaults ∪ values currently in use ∪ extra (from `lists` table), minus deleted.
export const PROPERTY_TYPES = ["Retail", "Industrial", "Land", "Multi-Tenant", "Office"];

export const PROPERTY_SUBTYPES = [
  "QSR", "Fast Casual", "Casual Dining", "Automotive", "Car Wash", "Medical Office",
  "Auto Parts", "Bank", "Early Education", "Vacant", "Grocery", "Convenience Store",
  "Gas Station", "Cellular", "Drug Store",
];

export const US_STATES = [
  "AL","AK","AZ","AR","CA","CO","CT","DE","FL","GA","HI","ID","IL","IN","IA","KS","KY","LA",
  "ME","MD","MA","MI","MN","MS","MO","MT","NE","NV","NH","NJ","NM","NY","NC","ND","OH","OK",
  "OR","PA","RI","SC","SD","TN","TX","UT","VT","VA","WA","WV","WI","WY","DC",
];

// Lets a workspace match phrase recognize "north dakota" as ND without the
// user having to know or type the two-letter code. Longest names first
// doesn't matter here since lookup is by exact multi-word key, not substring
// — the phrase parser in lib/workspaceMatch.ts handles the substring search.
export const STATE_NAME_TO_CODE: Record<string, string> = {
  alabama: "AL", alaska: "AK", arizona: "AZ", arkansas: "AR", california: "CA",
  colorado: "CO", connecticut: "CT", delaware: "DE", florida: "FL", georgia: "GA",
  hawaii: "HI", idaho: "ID", illinois: "IL", indiana: "IN", iowa: "IA", kansas: "KS",
  kentucky: "KY", louisiana: "LA", maine: "ME", maryland: "MD", massachusetts: "MA",
  michigan: "MI", minnesota: "MN", mississippi: "MS", missouri: "MO", montana: "MT",
  nebraska: "NE", nevada: "NV", "new hampshire": "NH", "new jersey": "NJ", "new mexico": "NM",
  "new york": "NY", "north carolina": "NC", "north dakota": "ND", ohio: "OH", oklahoma: "OK",
  oregon: "OR", pennsylvania: "PA", "rhode island": "RI", "south carolina": "SC",
  "south dakota": "SD", tennessee: "TN", texas: "TX", utah: "UT", vermont: "VT",
  virginia: "VA", washington: "WA", "west virginia": "WV", wisconsin: "WI", wyoming: "WY",
  "district of columbia": "DC",
};

export const STAGE_COLORS: Record<string, string> = {
  "Selling Soon": "pill pill-slate",
  "BOV/Proposal": "pill pill-blue",
  "Listed - On Market": "pill pill-blue",
  "Negotiating LOI": "pill pill-amber",
  "Negotiating PSA": "pill pill-amber",
  "Under Contract": "pill pill-emerald",
  "Under Contract - Non-Refundable": "pill pill-emerald",
};

export const EXCHANGE_STATUSES = [
  "Sourcing Replacement",
  "Upleg Under Contract",
  "Closed - Won",
  "Closed - Lost",
  "Failed - Did Not Use Us",
  "Failed - Tax Taken",
];

export const UPX_STATUSES = [
  "Debating A 1031",
  "Downleg Listed For Sale",
  "Downleg Under Contract",
];

// Exactly these two, nothing else.
export const BN_STATUSES = ["Active", "On Pause"];

export const LISTING_INTEREST_LEVELS = [
  "Awaiting Feedback (Follow Up)",
  "Passed",
  "Interested",
  "LOI Submitted",
];

export const GEOGRAPHY_REGIONS = [
  "Northeast", "Mid-Atlantic", "Southeast", "Midwest", "Southwest", "West",
  "Pacific Northwest", "National",
];

export const GEOGRAPHY_OPTIONS = [...GEOGRAPHY_REGIONS, ...US_STATES];

export const BUYER_NEED_TYPES = ["Retail", "Office", "Industrial", "Land"];

export const PE_STATUSES = [
  "Not Contacted", "Contacted", "Meeting Scheduled", "Active Discussion",
  "Engaged / Client", "Passed",
];

export const ACCOUNT_CONTACT_TYPES = [
  "Acquisitions", "Mom & Pop Owner", "Tenant Contact", "Non-Net Lease Owner",
  "Private Equity Firm", "Investment Bank", "Developer",
];

// Legacy — may be unused post-rebuild of the Listings page. Don't wire in
// unless the Listings page actually needs it.
export const LISTING_ACTIVITY_TYPES = [
  "Viewed on Crexi", "Requested OM", "Toured Property", "Submitted LOI", "Made Offer", "Passed",
];

export const CLOSING_TYPES = ["CMBS", "Life Company", "Bank", "Bridge", "Agency", "Other"];

export const CLOSING_STATUSES = [
  "Application", "Term Sheet", "Underwriting", "Closing", "Closed", "Dead",
];

export const STATUS_COLORS: Record<string, string> = {
  "Sourcing Replacement": "pill pill-slate",
  "Upleg Under Contract": "pill pill-amber",
  "Closed - Won": "pill pill-emerald",
  "Failed - Did Not Use Us": "pill pill-red",
  "Failed - Tax Taken": "pill pill-red",
  "Debating A 1031": "pill pill-slate",
  "Downleg Listed For Sale": "pill pill-blue",
  "Downleg Under Contract": "pill pill-amber",
  Active: "pill pill-emerald",
  "On Pause": "pill pill-slate",
  "Not Contacted": "pill pill-slate",
  Contacted: "pill pill-blue",
  "Meeting Scheduled": "pill pill-amber",
  "Active Discussion": "pill pill-amber",
  "Engaged / Client": "pill pill-emerald",
  Passed: "pill pill-red",
  "Awaiting Feedback (Follow Up)": "pill pill-slate",
  Interested: "pill pill-blue",
  "LOI Submitted": "pill pill-amber",
  "Viewed on Crexi": "pill pill-slate",
  "Requested OM": "pill pill-blue",
  "Toured Property": "pill pill-blue",
  "Submitted LOI": "pill pill-amber",
  "Made Offer": "pill pill-emerald",
};

export const DEFAULT_TAGS = [
  "1031 Referral Broker","Attorneys","Blue Chip Net Lease Owner","Broker We Transacted With (Buyside)",
  "Broker We Transacted With (Sellside)","Buyer On Judson's Sellside Transaction","Car Wash Operator",
  "Current NYC Apartment Owner (Prospective 1031 Client)","Developer",
  "Former NYC Apartment Owners (Past 1031s)","Franchisee Automotive Buyer","Industrial Family Office",
  "Industrial Institutional Owner","Industrial/Retail PE Firm","Institutional Healthcare Owner",
  "Institutional Industrial/Office/Retail/Multifamily Owner","Institutional SLBs","Judson's Business Cards",
  "Judson's Buyer/Seller Sheet","Leasing Broker","Lender","Misc. High Cap Rates","Mom & Pop Industrial Owner",
  "Mom & Pop Owner","Mom & Pop Selling Soon","Net Lease Institutional Owner",
  "Non-Net Lease Owner (Bonus Buyer)","Owner/User","Private Equity","Private Net Lease Investment Firm",
  "Prospective SLB (Sale Leaseback)","REIT","Sale Leaseback Buyer","Seller On Judson's Buyside Transaction",
  "Submitted LOI On Judson's Listing","Tenant Contact","Upcoming 1031 Exchange (Business/Non Apt Owner)",
  "Upcoming Sellers","Value-Add Net Lease Buyer"
];

export const DEFAULT_TENANTS = [
  "7-Eleven","Wawa","Sheetz","Casey's General Stores","Circle K","QuikTrip","RaceTrac","Royal Farms",
  "Murphy USA","Speedway","Love's Travel Stops","Pilot Flying J","Sunoco","Thorntons","Maverik","Kwik Trip",
  "Buc-ee's","Cumberland Farms","Rutter's","Valero","Shell","BP","Marathon","McDonald's","Chick-fil-A",
  "Taco Bell","KFC","Wendy's","Burger King","Starbucks","Dunkin'","Chipotle","Raising Cane's","Whataburger",
  "Culver's","Zaxby's","Bojangles","Dutch Bros","7 Brew","Scooter's Coffee","Jersey Mike's","Jimmy John's",
  "Subway","Arby's","Popeyes","Sonic","Jack in the Box","Five Guys","Panda Express","Wingstop","Shake Shack",
  "Domino's","Papa John's","Pizza Hut","Panera Bread","Applebee's","Chili's","Texas Roadhouse",
  "LongHorn Steakhouse","Olive Garden","Outback Steakhouse","Cracker Barrel","Denny's","IHOP","First Watch",
  "Buffalo Wild Wings","Dave & Buster's","Dollar General","Dollar Tree","Family Dollar","Five Below",
  "Ollie's Bargain Outlet","Ross Dress for Less","TJ Maxx","Marshalls","Burlington","At Home",
  "Grocery Outlet","AutoZone","O'Reilly Auto Parts","Advance Auto Parts","NAPA Auto Parts","Pep Boys",
  "Discount Tire","Mavis Tire","Firestone Complete Auto Care","Goodyear","Les Schwab","Belle Tire",
  "Big O Tires","Take 5 Oil Change","Jiffy Lube","Valvoline","Meineke","Mister Car Wash",
  "Tidal Wave Auto Spa","Super Star Car Wash","Club Car Wash","Tommy's Express","Quick Quack Car Wash",
  "WhiteWater Express","Planet Fitness","LA Fitness","Anytime Fitness","Crunch Fitness","EOS Fitness",
  "Orangetheory Fitness","Workout Anytime","CVS","Walgreens","Rite Aid","Fresenius","DaVita","Aspen Dental",
  "Concentra","ATI Physical Therapy","HCA Healthcare","MedExpress","American Family Care","Home Depot",
  "Lowe's","Tractor Supply","Floor & Decor","Harbor Freight","Sherwin-Williams","Ferguson",
  "Builders FirstSource","Beacon Building Products","Ace Hardware","Chase","Bank of America","Wells Fargo",
  "PNC","U.S. Bank","Truist","Fifth Third Bank","Regions Bank","Citizens Bank","Huntington Bank","KeyBank",
  "M&T Bank","First Citizens Bank","Comerica","First Horizon","Camping World","Bass Pro Shops","Cabela's",
  "Academy Sports + Outdoors","Dick's Sporting Goods","Rural King","United Rentals","Sunbelt Rentals",
  "Herc Rentals","U-Haul","Penske","Ryder","Grainger","Fastenal","AMC Theatres","Regal","Cinemark","Bowlero",
  "Topgolf","Main Event","Ashley Furniture","Rooms To Go","Mattress Firm","Bob's Discount Furniture",
  "Raymour & Flanigan","Arhaus","Ethan Allen","Havertys","Verizon","AT&T","T-Mobile","Comcast","Spectrum",
  "Best Buy","Firestone","Mavis","Monro","CarMax","Carvana","Enterprise Rent-A-Car","Hertz","Avis","FedEx",
  "UPS","DHL","Menards","PetSmart","Petco","Chewy","Sleep Number","Aaron's","Rent-A-Center","Big Lots","Ross",
  "Kohl's","Nordstrom Rack","Ulta Beauty","Sally Beauty","Sephora","Aldi","Lidl","Trader Joe's","Whole Foods",
  "Publix","Kroger","H-E-B","Albertsons","Safeway","Food Lion","Giant","Wegmans","Sprouts Farmers Market",
  "Winn-Dixie","Meijer","Casey's","Love's","Pilot","Flying J","Chevron","Checkers","Church's Chicken",
  "Firehouse Subs","Citizens","First Citizens","TD Bank","Santander","Capital One",
  "Navy Federal Credit Union","Orangetheory","Academy Sports","AMC","Portillo's","Sweetgreen","CAVA",
  "Tropical Smoothie Cafe","Smoothie King","Golden Corral","Ruth's Chris","BJ's Restaurant & Brewhouse",
  "Cheddar's Scratch Kitchen","Logan's Roadhouse","Freddy's Frozen Custard & Steakburgers","Steak 'n Shake",
  "Cook Out","El Pollo Loco","Del Taco",
  "Frito-Lay","CareNow","Christian Brothers Automotive","Taco Bueno","Costco","Walmart","Driven Brands",
  "City Barbeque","Dash In","Big Dan's Car Wash","Patient First","National Tire & Battery (NTB)",
  "Penn Medicine","PureCycle","Hannaford","HomeGoods","ShopRite","HTeaO","Swig","Habit Burger",
  "Express Oil Change & Tire Engineers","Gateway Supply","Prisma Health","Caribou Coffee","Slim Chickens",
  "Stanton Optical","McAllister's Deli","Splash in Car Wash","Zoe's Kitchen","GEICO","HomeSense","USPS",
  "Supercuts","Staples","Modell's","Bed Bath & Beyond","AC Moore","Bealls","Red Robin","BB&T Bank",
  "Citibank","PDQ","Vitamin Shoppe","Tide Cleaners","The Fresh Market","WellStreet Urgent Care",
  "Teriyaki Madness","Kay Jewelers","Heartland Dental","Piedmont Urgent Care","Athletico Physical Therapy",
  "Moe's Southwest Grill","Chicken Salad Chick","Blaze Pizza"
];
