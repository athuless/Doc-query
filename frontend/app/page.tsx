"use client";

import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import type { Session } from "@supabase/supabase-js";

import { supabase } from "../lib/supabase";
import Dashboard from "../components/Dashboard";

export default function Home() {
  const [session, setSession] = useState<Session | null>(null);

  const [initialLoading, setInitialLoading] = useState(true);
  const [loading, setLoading] = useState(false);

  const [isSignup, setIsSignup] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);

  // Check authentication and listen for session changes

  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(
      (_event, currentSession) => {
        setSession(currentSession);
        setInitialLoading(false);
      }
    );

    return () => subscription.unsubscribe();
  }, []);

  // Login and signup

  const handleAuth = async (
    e: FormEvent<HTMLFormElement>
  ) => {
    e.preventDefault();

    if (loading) return;

    setMessage("");
    setIsError(false);
    setLoading(true);

    try {
      if (isSignup) {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
        });

        if (error) throw error;

        setPassword("");

        if (data.session) {
          setSession(data.session);
          setMessage("Welcome to DocQuery!");
        } else {
          setMessage(
            "Account created. Check your email for confirmation."
          );

          setIsSignup(false);
        }
      } else {
        const { data, error } =
          await supabase.auth.signInWithPassword({
            email: email.trim(),
            password,
          });

        if (error) throw error;

        setSession(data.session);
        setPassword("");
        setMessage("Welcome back!");
      }
    } catch (error) {
      setIsError(true);

      setMessage(
        error instanceof Error
          ? error.message
          : "Something went wrong. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  // Logout

  const handleLogout = async () => {
    setMessage("");
    setIsError(false);

    try {
      const { error } = await supabase.auth.signOut();

      if (error) throw error;

      setSession(null);
      setPassword("");
      setEmail("");
      setIsSignup(false);
      setShowPassword(false);

      setMessage("See you next time!");
    } catch {
      setIsError(true);
      setMessage("Unable to log out. Please try again.");
    }
  };

  // Switch between login and signup

  const switchMode = () => {
    setIsSignup((previous) => !previous);
    setPassword("");
    setMessage("");
    setIsError(false);
    setShowPassword(false);
  };

  // Initial loading screen

  if (initialLoading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#faf7f0] text-[#244b3b]">
        <div className="text-center">

          <div className="mx-auto mb-5 grid h-16 w-16 -rotate-6 place-items-center rounded-2xl bg-[#244b3b] text-3xl text-[#f8d785]">
            ✦
          </div>

          <h1 className="text-2xl font-bold">
            DocQuery.
          </h1>

          <div className="mx-auto mt-5 h-6 w-6 animate-spin rounded-full border-2 border-[#8eaa7e] border-t-transparent" />

          <p className="mt-4 text-sm text-[#647064]">
            Getting your workspace ready…
          </p>

        </div>
      </main>
    );
  }

  // Show dashboard when authenticated

  if (session) {
    return (
      <Dashboard
        key={session.user.id}
        session={session}
        onLogout={handleLogout}
        authMessage={message}
      />
    );
  }

  // Login and signup page

  return (
    <main className="min-h-screen bg-[#faf7f0] text-[#263d32]">

      {/* Header */}

      <header className="flex items-center justify-between px-6 py-6 sm:px-12">

        <div className="flex items-center gap-3">

          <div className="grid h-11 w-11 -rotate-6 place-items-center rounded-2xl bg-[#244b3b] text-2xl text-[#f8d785] shadow-sm">
            ✦
          </div>

          <div>
            <h1 className="text-2xl font-bold tracking-tight">
              Doc
              <span className="text-[#a94a2d]">
                Query.
              </span>
            </h1>

            <p className="text-[10px] font-medium tracking-wide text-[#647064]">
              Good questions. Real sources.
            </p>
          </div>

        </div>

        <span className="hidden rounded-full border border-[#ded8cb] bg-[#fffdf8] px-4 py-2 text-xs font-semibold text-[#647064] sm:block">
          Your document study buddy ✦
        </span>

      </header>

      {/* Main Layout */}

      <div className="mx-auto grid min-h-[80vh] max-w-7xl items-center gap-12 px-6 pb-12 md:grid-cols-2 md:px-12 lg:gap-20">

        {/* Welcome Section */}

        <section className="relative">

          <span className="inline-flex -rotate-2 rounded-full bg-[#e3ebd8] px-4 py-2 text-xs font-bold uppercase tracking-widest text-[#31583d]">
            A smarter way to read
          </span>

          <h2 className="mt-7 text-5xl font-bold leading-[1.1] tracking-tight sm:text-6xl">

            Your documents.

            <br />

            Your questions.

            <br />

            <span className="text-[#a94a2d]">
              Real answers.
            </span>

          </h2>

          <p className="mt-6 max-w-md text-base leading-8 text-[#647064]">

            Stop getting lost in endless pages.
            Upload your PDFs, ask questions, and discover
            answers backed by your own documents.

          </p>

          {/* Example Conversation Card */}

          <div className="relative mt-10 max-w-md rotate-[-1deg] rounded-3xl border border-[#e1dbce] bg-[#fffdf8] p-5 shadow-sm sm:p-6">

            <div className="absolute -right-3 -top-4 rotate-12 rounded-xl bg-[#f8d785] px-3 py-2 text-2xl text-[#79551d] shadow-sm">
              ✦
            </div>

            <p className="mb-4 text-[10px] font-bold uppercase tracking-widest text-[#68776a]">
              A little preview
            </p>

            {/* Example User Question */}

            <div className="ml-auto max-w-[90%] rounded-2xl rounded-tr-sm bg-[#244b3b] px-4 py-3 text-sm text-white">

              What is the annual leave policy?

            </div>

            {/* Example AI Answer */}

            <div className="mt-4 rounded-2xl rounded-tl-sm border border-[#e0decd] bg-[#f4f3e9] p-4">

              <p className="mb-2 text-xs font-bold text-[#31583d]">
                ✦ DocQuery
              </p>

              <p className="text-sm leading-6">

                Employees are entitled to 30 days of
                annual leave per year.

              </p>

              <div className="mt-4 flex flex-wrap items-center gap-2">

                <span className="rounded-md bg-[#e0e9d5] px-2 py-1 text-xs font-bold text-[#31583d]">
                  [1]
                </span>

                <span className="text-xs font-medium text-[#647064]">
                  EmployeePolicy.pdf · Page 3
                </span>

              </div>

            </div>

            <p className="mt-4 text-[10px] text-[#647064]">
              Illustrative example using fictional document data.
            </p>

          </div>

          {/* Feature Tags */}

          <div className="mt-8 flex flex-wrap gap-2">

            <span className="rounded-full border border-[#d9dfcf] bg-[#edf2e5] px-3 py-2 text-xs font-semibold text-[#31583d]">
              ✓ Private workspace
            </span>

            <span className="rounded-full bg-[#f9e0c9] px-3 py-2 text-xs font-semibold text-[#a94a2d]">
              ✦ Source citations
            </span>

            <span className="rounded-full bg-[#f9e9ba] px-3 py-2 text-xs font-semibold text-[#79551d]">
              PDF powered
            </span>

          </div>

        </section>

        {/* Authentication Card */}

        <section className="mx-auto w-full max-w-md">

          <div className="rounded-[32px] border border-[#e1dbce] bg-[#fffdf8] p-7 shadow-sm sm:p-10">

            <div className="mb-6 grid h-14 w-14 -rotate-6 place-items-center rounded-2xl bg-[#e3ebd8] text-3xl text-[#244b3b]">
              ✦
            </div>

            <p className="text-[11px] font-bold uppercase tracking-[.2em] text-[#a94a2d]">

              {isSignup
                ? "Let's get started"
                : "Nice to see you again"}

            </p>

            <h2 className="mt-3 text-3xl font-bold tracking-tight">

              {isSignup
                ? "Create your account."
                : "Welcome back."}

            </h2>

            <p className="mt-3 text-sm leading-6 text-[#647064]">

              {isSignup
                ? "Create your own workspace for documents, questions and discoveries."
                : "Your documents are waiting. Let's find some answers."}

            </p>

            {/* Login / Signup Switch */}

            <div className="mt-7 flex rounded-xl bg-[#f2eee4] p-1">

              <button
                type="button"
                disabled={loading}
                onClick={() => {
                  if (isSignup) switchMode();
                }}
                className={`flex-1 rounded-lg py-2.5 text-sm font-semibold transition ${
                  !isSignup
                    ? "bg-[#fffdf8] text-[#244b3b] shadow-sm"
                    : "text-[#647064]"
                }`}
              >
                Login
              </button>

              <button
                type="button"
                disabled={loading}
                onClick={() => {
                  if (!isSignup) switchMode();
                }}
                className={`flex-1 rounded-lg py-2.5 text-sm font-semibold transition ${
                  isSignup
                    ? "bg-[#fffdf8] text-[#244b3b] shadow-sm"
                    : "text-[#647064]"
                }`}
              >
                Sign up
              </button>

            </div>

            {/* Authentication Form */}

            <form
              onSubmit={handleAuth}
              className="mt-7 space-y-5"
            >

              {/* Email */}

              <div>

                <label
                  htmlFor="email"
                  className="mb-2 block text-xs font-bold text-[#31583d]"
                >
                  Email address
                </label>

                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  disabled={loading}
                  className="w-full rounded-xl border border-[#ded8cb] bg-[#faf7f0] px-4 py-3.5 text-sm outline-none transition placeholder:text-[#9a9e93] focus:border-[#8eaa7e] focus:ring-2 focus:ring-[#d8e4ce] disabled:opacity-60"
                />

              </div>

              {/* Password */}

              <div>

                <label
                  htmlFor="password"
                  className="mb-2 block text-xs font-bold text-[#31583d]"
                >
                  Password
                </label>

                <div className="relative">

                  <input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete={
                      isSignup
                        ? "new-password"
                        : "current-password"
                    }
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) =>
                      setPassword(e.target.value)
                    }
                    required
                    minLength={isSignup ? 6 : undefined}
                    disabled={loading}
                    className="w-full rounded-xl border border-[#ded8cb] bg-[#faf7f0] py-3.5 pl-4 pr-16 text-sm outline-none transition placeholder:text-[#9a9e93] focus:border-[#8eaa7e] focus:ring-2 focus:ring-[#d8e4ce] disabled:opacity-60"
                  />

                  <button
                    type="button"
                    onClick={() =>
                      setShowPassword(!showPassword)
                    }
                    aria-label={
                      showPassword
                        ? "Hide password"
                        : "Show password"
                    }
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-semibold text-[#647064] hover:text-[#a94a2d]"
                  >

                    {showPassword ? "Hide" : "Show"}

                  </button>

                </div>

                {isSignup && (
                  <p className="mt-2 text-[11px] text-[#647064]">
                    Use at least 6 characters. A longer,
                    unique password is recommended.
                  </p>
                )}

              </div>

              {/* Status Message */}

              {message && (
                <div
                  role={isError ? "alert" : "status"}
                  className={`rounded-xl border p-3 text-xs leading-relaxed ${
                    isError
                      ? "border-[#e4b5a4] bg-[#fff0e9] text-[#963e25]"
                      : "border-[#cbd8be] bg-[#e7efdd] text-[#31583d]"
                  }`}
                >
                  {message}
                </div>
              )}

              {/* Submit Button */}

              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-3 rounded-xl bg-[#244b3b] py-4 text-sm font-bold text-white shadow-sm transition hover:bg-[#183b2d] disabled:opacity-60"
              >

                {loading ? (
                  <>
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />

                    {isSignup
                      ? "Creating account…"
                      : "Logging in…"}
                  </>
                ) : (
                  <>
                    {isSignup
                      ? "Create my workspace"
                      : "Enter my workspace"}

                    <span aria-hidden="true">→</span>
                  </>
                )}

              </button>

            </form>

            {/* Switch Mode */}

            <p className="mt-6 text-center text-xs text-[#647064]">

              {isSignup
                ? "Already have an account?"
                : "New to DocQuery?"}

              {" "}

              <button
                type="button"
                onClick={switchMode}
                disabled={loading}
                className="font-bold text-[#a94a2d] hover:underline"
              >

                {isSignup
                  ? "Login"
                  : "Create an account"}

              </button>

            </p>

            {/* Privacy Notice */}

            <div className="mt-7 border-t border-[#e5dfd3] pt-5">

              <p className="text-center text-[11px] leading-6 text-[#647064]">

                Your workspace is account-specific.
                Documents are stored in Supabase, and text
                and questions are processed by Cloudflare AI.
                Avoid uploading sensitive information.

              </p>

            </div>

          </div>

          <p className="mt-5 text-center text-xs text-[#647064]">

            Less searching. More understanding. ✦

          </p>

        </section>

      </div>

      {/* Footer */}

      <footer className="border-t border-[#e5dfd3] px-6 py-5 text-center">

        <p className="text-xs text-[#647064]">
          DocQuery · Built for curious minds.
        </p>

      </footer>

    </main>
  );
}