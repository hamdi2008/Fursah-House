import { render, screen } from "@testing-library/react";
import Link from "next/link";
import { describe, expect, it } from "vitest";
import { Logo } from "@/components/brand/Logo";

describe("Logo", () => {
  it("exposes only the English name to assistive tech", () => {
    render(
      <Link href="/" aria-label="Fursah House home">
        <Logo />
      </Link>,
    );
    expect(screen.getByRole("link", { name: "Fursah House home" })).toBeTruthy();
    const arabic = screen.getByText("فرصة");
    expect(arabic.getAttribute("lang")).toBe("ar");
    expect(arabic.getAttribute("dir")).toBe("rtl");
    expect(arabic.getAttribute("aria-hidden")).toBe("true");
  });
});
