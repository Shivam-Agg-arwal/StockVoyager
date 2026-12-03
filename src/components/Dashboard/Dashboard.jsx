import React, { useEffect, Suspense } from "react";
import { PageLoading } from "../ui";
import { Outlet } from "react-router-dom";
import Sidebar from "./Sidebar";
import { refreshUser } from "../../api/me";
import useAlertWatcher from "./Watchlist/useAlertWatcher";
import WelcomeTour from "./WelcomeTour";
import MobileTabBar from "./MobileTabBar";
import AskVee from "./AskVee";

const Dashboard = () => {
    // pull the latest account (credits, lists, alerts) once per visit
    useEffect(() => { refreshUser().catch(() => {}); }, []);
    useAlertWatcher();
    return (
        <div className="flex flex-row w-full min-h-[calc(100vh-4rem)] bg-page">
            <Sidebar />
            <WelcomeTour />
            <main className="flex-1 min-w-0 bg-page pb-[calc(8rem+env(safe-area-inset-bottom,0px))] md:pb-20">
                <Suspense fallback={<PageLoading />}>
                    <Outlet />
                </Suspense>
            </main>
            <MobileTabBar />
            <AskVee />
        </div>
    );
};

export default Dashboard;
