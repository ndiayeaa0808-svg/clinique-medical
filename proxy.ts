import { NextResponse, type NextRequest } from "next/server";

import { isSupabaseConfigured } from "@/lib/env";
import {
  ACCESS_DENIED_ROUTE,
  AUTH_ROUTES,
  isPasswordResetRoute,
  isStaffRole,
  pickPrimaryRole,
  ROLE_HOME,
} from "@/lib/permissions/roles";
import { createProxyClient } from "@/lib/supabase/proxy";

/**
 * Application privée : tout est protégé par défaut, sauf les pages
 * d'authentification et les routes API qui gèrent elles-mêmes leur sécurité.
 * Les comptes sans rôle « personnel » sont renvoyés vers /acces-refuse.
 */
function isAuthPage(pathname: string): boolean {
  return AUTH_ROUTES.some((route) => pathname === route || pathname.startsWith(`${route}/`));
}

function isApiRoute(pathname: string): boolean {
  return pathname.startsWith("/api/");
}

/**
 * Ressources techniques publiques (PWA, favicon, robots) : elles doivent être
 * servies sans session pour que le manifeste et les icônes soient récupérables
 * avant connexion. Le reste de l'application reste protégé.
 */
function isPublicAsset(pathname: string): boolean {
  return (
    pathname === "/manifest.webmanifest" ||
    pathname === "/sw.js" ||
    pathname === "/offline.html" ||
    pathname === "/robots.txt" ||
    pathname === "/sitemap.xml" ||
    pathname === "/icon.svg"
  );
}

function redirectTo(request: NextRequest, pathname: string, next?: string) {
  const url = request.nextUrl.clone();
  url.pathname = pathname;
  url.search = "";
  if (next) {
    url.searchParams.set("next", next);
  }
  return NextResponse.redirect(url);
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (pathname === ACCESS_DENIED_ROUTE) {
    return NextResponse.next();
  }

  if (!isSupabaseConfigured()) {
    if (isAuthPage(pathname) || isApiRoute(pathname) || isPublicAsset(pathname)) {
      return NextResponse.next();
    }
    return redirectTo(request, "/connexion", pathname);
  }

  const { supabase, getResponse } = createProxyClient(request);

  // `getSession` lit le JWT depuis les cookies (aucune latence réseau tant que
  // le jeton est valide). La vérification forte (`getUser`) et le contrôle des
  // rôles sont faits une seule fois côté serveur, dans les layouts protégés.
  const {
    data: { session },
  } = await supabase.auth.getSession();
  const user = session?.user;

  if (!user) {
    if (isAuthPage(pathname) || isApiRoute(pathname) || isPublicAsset(pathname)) {
      return getResponse();
    }
    return redirectTo(request, "/connexion", pathname);
  }

  // La page de réinitialisation doit rester accessible avec la session de
  // récupération créée par le lien email (sinon la redirection par rôle
  // empêche l'utilisateur de définir son nouveau mot de passe).
  if (isPasswordResetRoute(pathname)) {
    return getResponse();
  }

  // Le rôle n'est nécessaire que pour rediriger un utilisateur déjà connecté
  // qui ouvre une page d'authentification (cas rare). Les pages protégées
  // gèrent elles-mêmes les rôles : on évite une requête base à chaque clic.
  if (isAuthPage(pathname)) {
    const { data: roleRows } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", user.id)
      .eq("is_active", true);

    const role = pickPrimaryRole((roleRows ?? []).map((row) => row.role));

    if (!isStaffRole(role)) {
      return redirectTo(request, ACCESS_DENIED_ROUTE);
    }

    return NextResponse.redirect(new URL(ROLE_HOME[role], request.url));
  }

  return getResponse();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|map|txt|xml|woff|woff2|ttf)$).*)",
  ],
};
