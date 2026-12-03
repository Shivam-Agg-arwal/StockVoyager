const express = require("express");
const router = express.Router();
const { getIpos, apply, withdraw } = require("../controllers/Ipo");
const { auth } = require("../middlewares/auth");

router.get("/", auth, getIpos);
router.post("/apply", auth, apply);
router.post("/:id/withdraw", auth, withdraw);

module.exports = router;
