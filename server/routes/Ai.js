const express = require("express");
const router = express.Router();
const ai = require("../controllers/Ai");
const { auth } = require("../middlewares/auth");

router.get("/status", auth, ai.status);
router.get("/explain/:symbol", auth, ai.explain);
router.post("/chat", auth, ai.chat);

module.exports = router;
