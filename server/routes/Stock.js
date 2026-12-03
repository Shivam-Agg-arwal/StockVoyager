const express = require("express");
const router = express.Router();
const { buyStock, sellStock, listOrders, cancelOrder, setCharges, tax } = require("../controllers/Stock");
const { auth } = require("../middlewares/auth");

router.post("/buyStock", auth, buyStock);
router.post("/sellStock", auth, sellStock);
router.get("/orders", auth, listOrders);
router.post("/orders/:id/cancel", auth, cancelOrder);
router.post("/charges", auth, setCharges);
router.get("/tax", auth, tax);

module.exports = router;
