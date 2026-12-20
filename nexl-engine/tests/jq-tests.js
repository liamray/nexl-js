const assert = require('assert');
const path = require('path');
const nexlJq = require('../nexl-engine/nexl-jq');

var source = {
	fileContent: JSON.stringify({
		users: [
			{name: 'Ada', active: true, score: 9},
			{name: 'Linus', active: false, score: 7},
			{name: 'Grace', active: true, score: 10}
		],
		numbers: [1, 2, 3],
		config: {enabled: true, retries: 2}
	})
};

assert.deepStrictEqual(nexlJq.nexlizeJq(source, '.users[].name'), ['Ada', 'Linus', 'Grace']);
assert.deepStrictEqual(nexlJq.nexlizeJq(source, '.users[] | select(.active) | .name'), ['Ada', 'Grace']);
assert.deepStrictEqual(nexlJq.nexlizeJq(source, '[.users[].name]'), [['Ada', 'Linus', 'Grace']]);
assert.deepStrictEqual(nexlJq.nexlizeJq(source, '.numbers | map(. * 2)'), [[2, 4, 6]]);
assert.deepStrictEqual(nexlJq.nexlizeJq(source, '.users[] | {name, score}'), [
	{name: 'Ada', score: 9},
	{name: 'Linus', score: 7},
	{name: 'Grace', score: 10}
]);
assert.deepStrictEqual(nexlJq.nexlizeJq(source, '.users[] | select(.score >= 10) | .name'), ['Grace']);
assert.deepStrictEqual(nexlJq.nexlizeJq(source, '.users[] | select(.active and .score > 9) | .name'), ['Grace']);
assert.deepStrictEqual(nexlJq.nexlizeJq(source, '.users[] | select(.active == false)'), [
	{name: 'Linus', active: false, score: 7}
]);
assert.deepStrictEqual(nexlJq.nexlizeJq(source, '.missing'), [null]);
assert.deepStrictEqual(nexlJq.nexlizeJq(source, '.users[] | select(.score > 100)'), []);
assert.deepStrictEqual(nexlJq.nexlizeJq(source, '.config | keys'), [['enabled', 'retries']]);
assert.deepStrictEqual(nexlJq.nexlizeJq(source, '.config | has("enabled")'), [true]);
assert.deepStrictEqual(nexlJq.nexlizeJq(source, '.users | length'), [3]);
assert.deepStrictEqual(nexlJq.nexlizeJq(source, '.numbers | add'), [6]);
assert.deepStrictEqual(nexlJq.nexlizeJq(source, '.numbers + [4]'), [[1, 2, 3, 4]]);
assert.deepStrictEqual(nexlJq.nexlizeJq(source, '.users[0].name, .config.enabled'), ['Ada', true]);
assert.deepStrictEqual(nexlJq.nexlizeJq(source, '1, 2 | . * 3'), [1, 6]);
assert.deepStrictEqual(nexlJq.nexlizeJq(source, '.'), [JSON.parse(source.fileContent)]);

var jsonSourcePath = path.join(__dirname, 'nexl-sources', 'jq-source.json');
var jsonSourceDir = path.dirname(jsonSourcePath);
assert.deepStrictEqual(nexlJq.nexlizeJq({filePath: jsonSourcePath, basePath: jsonSourceDir}, '.items[]'), ['red', 'green', 'blue']);
assert.throws(function () {
	nexlJq.nexlizeJq({filePath: __filename, basePath: jsonSourceDir}, '.');
});

assert.throws(function () {
	nexlJq.nexlizeJq(source, '.users[');
});
assert.throws(function () {
	nexlJq.nexlizeJq({fileContent: '{invalid'}, '.');
});
assert.throws(function () {
	nexlJq.nexlizeJq({}, '.');
});

console.log('jq-like evaluator tests passed');
