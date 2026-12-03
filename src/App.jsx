import React, { lazy, Suspense } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import { useSelector } from "react-redux";
import { PageLoading } from "./components/ui";
import Login from "./components/authentication/Login";
import Signup from "./components/authentication/Signup";
const ForgotPassword = lazy(() => import("./components/authentication/ForgotPassword"));
const ResetSuccess = lazy(() => import("./components/authentication/ResetSuccess"));
const VerifyEmail = lazy(() => import("./components/authentication/VerifyEmail"));
const NavBar = lazy(() => import("./components/NavBar/NavBar"));
const Dashboard = lazy(() => import("./components/Dashboard/Dashboard"));
const Calculator = lazy(() => import("./components/Dashboard/Calculator/Calculator"));
const Portfolio = lazy(() => import("./components/Dashboard/Portfolio"));
const WatchList = lazy(() => import("./components/Dashboard/WatchList"));
const Settings = lazy(() => import("./components/Dashboard/Settings"));
const NotFound = lazy(() => import("./components/Pages.jsx/NotFound"));
const UpdatePassword = lazy(() => import("./components/authentication/UpdatePassword"));
const WalletTab = lazy(() => import("./components/Dashboard/WalletTab"));
const Trading = lazy(() => import("./components/Dashboard/TradeCenter/Trading"));
const StockGuard = lazy(() => import("./components/Dashboard/StockView/StockGuard"));
const GamingHub = lazy(() => import("./components/Dashboard/GamingHub/GamingHub"));
const SpeedyMath = lazy(() => import("./components/Dashboard/GamingHub/Games/SpeedyMath/SpeedyMath"));
const FinancialQuiz = lazy(() => import("./components/Dashboard/GamingHub/Games/FinancialQuiz/FinancialQuiz"));
const WhoGetsMore = lazy(() => import("./components/Dashboard/GamingHub/Games/WhoGetsMore/WhoGetsMore"));
const WordSearchMain = lazy(() => import("./components/Dashboard/GamingHub/Games/WordSearch/WordSearchMain"));

export default function App() {
    const { user } = useSelector((state) => state.profile);
    const { signupData } = useSelector((state) => state.auth);
    return (
        <div className="overflow-x-hidden">
            {user && <Suspense fallback={<div className="h-16 border-b border-line bg-surface" />}><NavBar /></Suspense>}
            <Suspense fallback={<PageLoading />}>
            <Routes>
                <Route path="/" element={<Signup />} />
                <Route path="/signup" element={<Signup />} />
                <Route path="/forgotpassword" element={<ForgotPassword />} />
                <Route path="/resetsuccess" element={<ResetSuccess />} />
                <Route path="/verifyotp" element={signupData ? <VerifyEmail /> : <Navigate to="/signup" replace />} />
                <Route path="/login" element={<Login />} />
                <Route
                    path="/update-password/:token"
                    element={<UpdatePassword />}
                />

                {user && (
                    <Route element={<Dashboard />}>
                        <Route
                            path="/dashboard/profile"
                            element={<WalletTab />}
                        />
                        <Route
                            path="/dashboard/gamingHub"
                            element={<GamingHub />}
                        />
                        
                        <Route
                            path="/dashboard/gamingHub/speedyMath"
                            element={<SpeedyMath />}
                        />
                        
                        <Route
                            path="/dashboard/gamingHub/financialQuiz"
                            element={<FinancialQuiz />}
                        />
                        
                        <Route
                            path="/dashboard/gamingHub/whoGetsMore"
                            element={<WhoGetsMore />}
                        />
                        
                        <Route
                            path="/dashboard/gamingHub/wordSearch"
                            element={<WordSearchMain />}
                        />
                        

                        <Route
                            path="/dashboard/portfolio"
                            element={<Portfolio />}
                        />
                        <Route
                            path="/dashboard/watchlist"
                            element={<WatchList />}
                        />
                        <Route
                            path="/dashboard/setting"
                            element={<Settings />}
                        />
                        <Route
                            path="/dashboard/tradeCenter"
                            element={<Trading />}
                        />
                        <Route
                            path="/dashboard/investmentCalculator"
                            element={<Calculator/>}
                        />
                        <Route
                            path="/dashboard/stockView/:symbol"
                            element={<StockGuard />}
                        />
                        <Route path="*" element={<NotFound />} />
                    </Route>
                )}

                {/* signed out: app pages go to login instead of a 404 */}
                {!user && <Route path="/dashboard/*" element={<Navigate to="/login" replace />} />}
                {!user && <Route path="*" element={<NotFound />} />}
            </Routes>
            </Suspense>
        </div>
    );
}
