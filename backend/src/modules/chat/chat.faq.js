// Generic plant-care knowledge used when the chatbot can't tie a
// question to one of the user's own plants (or the person isn't asking
// about a specific plant at all). Deliberately simple, static content —
// no external knowledge API.

const GENERIC_WATERING_TIP =
  "As a general rule, check the top 2 inches of soil before watering — if it's dry, water thoroughly until it drains out the bottom; if it's still damp, wait a few more days. Overwatering kills far more houseplants than underwatering."

const GENERIC_LIGHT_TIP =
  "Most common houseplants do best in bright, indirect light — near a window but not in direct scorching sun. If a plant's leaves are pale or leggy (stretching toward light), it usually needs more light; if leaves are scorched or crispy at the edges, it's getting too much direct sun."

const PROBLEM_TIPS = {
  PROBLEM_YELLOW:
    "Yellow leaves are most often a sign of overwatering — check that the pot drains well and let the soil dry out more between waterings. It can also mean the plant needs more light, or is just naturally shedding an old lower leaf, which is normal.",
  PROBLEM_BROWN:
    "Brown, crispy tips usually mean low humidity or inconsistent watering, and sometimes a build-up of minerals from tap water. Try trimming the brown tips, watering a bit more consistently, and misting occasionally if the air is very dry.",
  PROBLEM_DROOPING:
    "Drooping or wilting is commonly either thirst (soil bone-dry) or the opposite — soggy, waterlogged roots. Check the soil moisture first: if it's dry, water it; if it's wet, hold off watering and check the drainage.",
  PROBLEM_PESTS:
    "Small bugs on or around a plant are often fungus gnats (usually harmless, linked to overly moist soil) or spider mites/mealybugs (which need treating). Let the topsoil dry out more between waterings, and wipe leaves down with a damp cloth — for a bigger infestation, a diluted neem oil spray usually helps.",
}

module.exports = { GENERIC_WATERING_TIP, GENERIC_LIGHT_TIP, PROBLEM_TIPS }
