import { render } from "@testing-library/react-native";
import React from "react";
import { getAuthRedirect } from "../src/app/_layout";
import DeleteAccountWebScreen from "../src/app/delete-account";
import PublicPrivacyScreen from "../src/app/privacy";

jest.mock("expo-router", () => ({
  useRouter: () => ({
    back: jest.fn(),
    canGoBack: jest.fn(() => true),
    push: jest.fn(),
    replace: jest.fn(),
  }),
}));

describe("Public Routes", () => {
  it("renders DeleteAccountWebScreen without crashing", () => {
    const { getAllByText, getByLabelText } = render(<DeleteAccountWebScreen />);
    expect(getAllByText("Exclusão de Conta").length).toBeGreaterThan(0);
    expect(getByLabelText("Voltar")).toBeTruthy();
  });

  it("renders PublicPrivacyScreen without crashing", () => {
    const { getAllByText, getByLabelText } = render(<PublicPrivacyScreen />);
    expect(getAllByText("Política de Privacidade").length).toBeGreaterThan(0);
    expect(getByLabelText("Voltar")).toBeTruthy();
  });

  it("does not redirect unauthenticated users on public routes", () => {
    expect(getAuthRedirect(false, false, "privacy")).toBeNull();
    expect(getAuthRedirect(false, false, "delete-account")).toBeNull();
    expect(getAuthRedirect(false, false, "legal")).toBeNull();
    expect(getAuthRedirect(false, false, "help")).toBeNull();
  });

  it("redirects unauthenticated users from protected routes", () => {
    expect(getAuthRedirect(false, false, "(tabs)")).toBe("/auth/login");
    expect(getAuthRedirect(false, false, "settings")).toBe("/auth/login");
  });

  it("allows protected routes in guest test mode", () => {
    expect(getAuthRedirect(false, false, "(tabs)", true)).toBeNull();
    expect(getAuthRedirect(false, false, "settings", true)).toBeNull();
  });

  it("redirects authenticated users away from auth routes", () => {
    expect(getAuthRedirect(false, true, "auth")).toBe("/(tabs)");
  });

  it("keeps the recovery session on the reset-password route", () => {
    expect(
      getAuthRedirect(false, true, "auth", false, "reset-password"),
    ).toBeNull();
    expect(getAuthRedirect(false, true, "auth", false, "login")).toBe(
      "/(tabs)",
    );
  });
});
