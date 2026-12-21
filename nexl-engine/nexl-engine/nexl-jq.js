const fs = require('fs');
const path = require('path');
const jqParser = require('./nexl-jq-parser');

function isWithinBasePath(filePath, basePath) {
	var relativePath = path.relative(basePath, filePath);
	return relativePath === '' || (relativePath !== '..' && relativePath.indexOf('..' + path.sep) !== 0 && !path.isAbsolute(relativePath));
}

function loadJsonSource(nexlSource) {
	if (!nexlSource || typeof nexlSource !== 'object') {
		throw '[nexlSource] must be an object';
	}

	var filePath;
	if (nexlSource.filePath !== undefined) {
		if (typeof nexlSource.filePath !== 'string' || nexlSource.filePath.length === 0) {
			throw '[filePath] must be a non-empty string';
		}
		filePath = path.resolve(nexlSource.filePath);
	}

	if (filePath && nexlSource.basePath) {
		var basePath = path.resolve(nexlSource.basePath);
		if (!isWithinBasePath(filePath, basePath)) {
			throw 'The [' + filePath + '] file is located out of [' + basePath + '] base path and cannot be read';
		}
	}

	var fileContent;
	if (nexlSource.fileContent !== undefined) {
		if (typeof nexlSource.fileContent !== 'string') {
			throw '[fileContent] must be a string for JSON input';
		}
		fileContent = nexlSource.fileContent;
	} else {
		if (!filePath) {
			throw '[fileContent] or [filePath] is required for JSON input';
		}
		try {
			fileContent = fs.readFileSync(filePath, nexlSource.fileEncoding || 'utf8');
		} catch (e) {
			throw 'Failed to read JSON file [' + filePath + ']. Reason: ' + e.message;
		}
	}

	try {
		return JSON.parse(fileContent);
	} catch (e) {
		var sourceName = filePath || 'provided content';
		throw 'Failed to parse JSON source [' + sourceName + ']. Reason: ' + e.message;
	}
}

function nexlizeJq(nexlSource, query) {
	return jqParser.run(query, loadJsonSource(nexlSource));
}

module.exports.nexlizeJq = nexlizeJq;
