const test = require('node:test');
const assert = require('node:assert/strict');

const { add, multiply, divide } = require('../src/math');

test('add returns the sum of positive numbers', () => {
  assert.equal(add(2, 3), 5);
});

test('add returns the sum of negative numbers', () => {
  assert.equal(add(-2, -3), -5);
});

test('add handles zero', () => {
  assert.equal(add(0, 0), 0);
});

test('multiply returns the product of positive numbers', () => {
  assert.equal(multiply(2, 3), 6);
});

test('multiply returns the product of negative numbers', () => {
  assert.equal(multiply(-2, -3), 6);
});

test('multiply handles zero', () => {
  assert.equal(multiply(5, 0), 0);
});

test('divide returns the quotient of positive numbers', () => {
  assert.equal(divide(8, 2), 4);
});

test('divide returns the quotient of negative numbers', () => {
  assert.equal(divide(-8, 2), -4);
});

test('divide throws RangeError when dividing by zero', () => {
  assert.throws(() => divide(8, 0), RangeError);
  assert.throws(() => divide(8, -0), RangeError);
});
