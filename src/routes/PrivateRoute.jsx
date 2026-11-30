import { Navigate, useLocation } from "react-router";
import LoaderDotted from "../components/common/LoaderDotted";
import useAuth from "../hooks/useAuth";
import { authReturnSearch } from "../utils/authReturn";

export default function PrivateRoute({ children }) {
  const { user, isUserLoading } = useAuth();
  const location = useLocation();

  
  if (isUserLoading) return <LoaderDotted />;

  return user ? (
    children
  ) : (
    <Navigate
      to={{ pathname: "/login", search: authReturnSearch(`${location.pathname}${location.search}${location.hash}`) }}
      state={{ ...location.state, from: `${location.pathname}${location.search}${location.hash}` }}
    />
  );
}
