/**
 * DatePicker: the hidden input that posts the date is disabled with the picker (a disabled
 * control is left out of the form data: HTML "constructing the entry list"), as TimePicker's
 * (`time-picker.spec.tsx`). 2026-12-02.
 */
import { createDOM } from "@qwik.dev/core/testing";
import { describe, expect, it } from "vitest";
import { DatePicker } from "./date-picker";

const hiddenInput = async (
  jsx: Parameters<Awaited<ReturnType<typeof createDOM>>["render"]>[0],
) => {
  const { screen, render } = await createDOM();
  await render(jsx);
  return screen.querySelector('input[type="hidden"][name="on"]') as
    HTMLInputElement | undefined;
};

describe("DatePicker hidden input", () => {
  it("posts the value while enabled", async () => {
    const input = await hiddenInput(
      <DatePicker.Root name="on" value="2026-12-02" label="Date">
        <DatePicker.Input />
      </DatePicker.Root>,
    );
    expect(input).toBeTruthy();
    expect(input?.getAttribute("value")).toBe("2026-12-02");
    expect(input?.hasAttribute("disabled")).toBe(false);
  });

  it("is disabled with the picker", async () => {
    const input = await hiddenInput(
      <DatePicker.Root name="on" value="2026-12-02" label="Date" disabled>
        <DatePicker.Input />
      </DatePicker.Root>,
    );
    expect(input).toBeTruthy();
    expect(input?.hasAttribute("disabled")).toBe(true);
  });
});
