// Static expert roster for the /experts directory page.
//
// SEAMLESS MIGRATION NOTE:
// Each entry's shape mirrors the "Become an Expert" Tally form
// (tally.so/r/OQLlpp) field-for-field. When there's enough real data in
// Tally, replace this static array with a fetch() (or a small build-time
// script) that pulls Tally submissions and maps them into this exact same
// shape. experts.html's render code only ever consumes an array of this
// shape — it does not care whether it came from this file or from Tally,
// so nothing in experts.html needs to change when you switch.
//
// Tally question                                  -> field here
// ------------------------------------------------   ------------------
// Name                                             -> name
// LinkedIn                                         -> linkedin
// "Explain your offer (I help X with Y)"           -> offer
// Booking link                                     -> bookingLink
// "Do you currently have paying clients?"          -> payingClients
//   Tally option text              -> payingClients value
//   "Yes, consistently"            -> "consistently"
//   "Yes, but inconsistently"      -> "inconsistently"
//   "I've had paying customers, but not currently" -> "past"
//   "Not yet"                      -> "not_yet"
// Email                                            -> (not included — internal
//                                                      only, never ships to
//                                                      the public bundle)
//
// These are the same mocked placeholders used in Pip's "Book an expert"
// Home tab (pip-bot/src/lib/experts.ts) — deliberately NOT real community
// members, since nobody has agreed to be listed yet. Replace each one with
// a real, vetted entry as Tally submissions come in. Set EXPERTS to an
// empty array to fall back to the "coming soon" teaser.

export const EXPERTS = [
  {
    id: "expert-one",
    name: "Expert One",
    offer: "I help new freelancers with client acquisition",
    linkedin: "https://linkedin.com/in/placeholder-expert-one",
    bookingLink: "https://calendly.com/placeholder/expert-one",
    payingClients: "consistently",
  },
  {
    id: "expert-two",
    name: "Expert Two",
    offer: "I help freelancers with pricing & packaging",
    linkedin: "https://linkedin.com/in/placeholder-expert-two",
    bookingLink: "https://calendly.com/placeholder/expert-two",
    payingClients: "consistently",
  },
  {
    id: "expert-three",
    name: "Expert Three",
    offer: "I help freelancers with positioning & personal brand",
    linkedin: "https://linkedin.com/in/placeholder-expert-three",
    bookingLink: "https://calendly.com/placeholder/expert-three",
    payingClients: "inconsistently",
  },
];
