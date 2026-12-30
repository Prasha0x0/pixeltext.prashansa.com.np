import assert from "node:assert/strict";
import test from "node:test";
import { liftPosition, readingTime, reviewTime, scanPosition, wordPose } from "../src/scene/timeline.ts";

test("review frame bisects the page and only scanned words rise", () => {
  assert.equal(scanPosition(reviewTime), 0.5);
  assert.equal(scanPosition(-1), 0);
  assert.equal(scanPosition(20), 1);
  assert.equal(wordPose(0.5, 0.53, 96).height, 0);
  assert.equal(wordPose(0.5, 0.2, 96).progress, 1);
  assert.ok(wordPose(0.5, 0.42, 96).progress < 1);
  assert.ok(wordPose(0.5, 0.2, 96).height > wordPose(0.5, 0.2, 14).height);
  assert.equal(wordPose(0.5, 0.2, 96).tremor, 0);
});


test("a picture effect lifts even a word touching the last row in 2.5 seconds", () => {
  assert.equal(wordPose(liftPosition(readingTime(0)), 1, 14).progress, 0);
  assert.equal(wordPose(liftPosition(readingTime(2.5)), 1, 14).progress, 1);
});

import {frameAt} from '../src/scene/timeline.ts';
test('camera, beam and proof mark follow the four chapters and close the loop',()=>{
  assert.deepEqual(frameAt(0),frameAt(21));
  assert.deepEqual([0,7,14,18].map(t=>frameAt(t).chapter),['paper','scan','proof','return']);
  assert.equal(frameAt(2).sweep,0);
  assert.equal(frameAt(11).sweep,1);
  assert.equal(frameAt(15).settle,1);
  assert.equal(frameAt(17).mark,1);
  assert.ok(frameAt(20).mark<1);
  assert.equal(frameAt(0).portraitWide,1);
  assert.equal(frameAt(6).portraitWide,0);
  assert.equal(frameAt(10).portraitSettle,0);
  assert.equal(frameAt(14).portraitSettle,1);
  assert.equal(frameAt(19).returnInk,0);
  assert.equal(frameAt(20).proofExit,1);
});
