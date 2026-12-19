import { Outlet } from "react-router";

export default function Layout() {
    return (
        <div className='p-4'>
            <Outlet />
        </div>
    );
}