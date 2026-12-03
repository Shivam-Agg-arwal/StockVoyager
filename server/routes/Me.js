const express = require("express");
const router = express.Router();
const { auth } = require("../middlewares/auth");
const me = require("../controllers/Me");

router.get("/", auth, me.getMe);
router.get("/mostTraded", me.mostTraded);
router.post("/credits", auth, me.addCredits);
router.get("/hub", auth, me.hub);
router.post("/challenge/claim", auth, me.claimChallenge);

router.post("/watchlists/create", auth, me.createWatchlist);
router.post("/watchlists/rename", auth, me.renameWatchlist);
router.post("/watchlists/delete", auth, me.deleteWatchlist);
router.post("/watchlists/add", auth, me.addToList);
router.post("/watchlists/remove", auth, me.removeFromList);

router.post("/alerts/add", auth, me.addAlert);
router.post("/alerts/remove", auth, me.removeAlert);
router.post("/alerts/triggered", auth, me.markAlertTriggered);

router.post("/savedQuestions/toggle", auth, me.toggleSavedQuestion);
router.post("/snapshot", auth, me.snapshot);
router.post("/photo", auth, me.setPhoto);
router.post("/photo/remove", auth, me.removePhoto);
router.post("/avatar", auth, me.setAvatar);
router.post("/reset", auth, me.resetPractice);
router.post("/delete", auth, me.deleteAccount);
router.post("/goals/add", auth, me.addGoal);
router.post("/goals/remove", auth, me.removeGoal);
router.post("/onboarding/done", auth, me.finishOnboarding);
router.post("/missions/claim", auth, me.claimMission);

module.exports = router;
