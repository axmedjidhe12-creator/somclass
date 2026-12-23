import React from "react";
import i18n from "@/i18n";
import { reportCrash } from "@/lib/reportCrash";
import ErrorPage from "../pages/ErrorPage";

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, errorInfo) {
    console.error("ErrorBoundary caught an error", error, errorInfo);
    reportCrash(error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <ErrorPage 
          code="500" 
          title={i18n.t("pages.crashed")} 
          message={i18n.t("pages.crashedHint")}
        />
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
