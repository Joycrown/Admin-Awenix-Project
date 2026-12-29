import { toast } from "react-toastify";
import { Suspense, useEffect } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";

import { useAuthContext } from "../utils/authContext";
import Header from "./header";
import Sidebar from "./sidebar";
import Preloader from "../components/preloader";

function ProtectedRoutes() {
  const { user } = useAuthContext();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    // Scroll to the section when the page mounts
    if (location.hash) {
      const sectionId = location.hash.substring(1);
      const element = document.getElementById(sectionId);
      if (element) {
        element.scrollIntoView({ behavior: "smooth" });
      }
    } else {
      // Scroll to the top of the page if no hash is provided
      window.scrollTo(0, 0);
    }
  }, [location]);

  // Expired tokens are renewed by utils/session.ts when a request needs it
  useEffect(() => {
    if (!user.accessToken) {
      navigate("/account/login", { replace: true });
      return;
    }

    if (user.userType === "user") {
      toast.error("You are not authorized...");
      window.location.href = `https://awenixagroalliedservices.ng/account/login`;
    }
  }, [navigate, user.accessToken, user.userType]);

  return (
    <>
      <Header />
      <main className="flex items-stretch">
        <Sidebar mobile={false} />
        <section
          style={{ maxHeight: "calc(100vh - 77px)" }}
          className="max-sm:!min-h-screen max-sm:!max-h-full flex-1 bg-default-700 bg-opacity-20 p-4 md:px-6 sm:overflow-y-auto"
        >
          <Suspense fallback={<Preloader />}>
            <Outlet />
          </Suspense>
        </section>
      </main>
    </>
  );
}

export default ProtectedRoutes;
