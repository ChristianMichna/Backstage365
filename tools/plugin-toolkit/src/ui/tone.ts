import { refusedOf, type Recording } from "../core/recording";

/** The colour a run has in every list. */
export function toneOf(recording: Recording): "good" | "warn" | "bad" {
    if (recording.crash) return "bad";
    return refusedOf(recording).length ? "warn" : "good";
}
