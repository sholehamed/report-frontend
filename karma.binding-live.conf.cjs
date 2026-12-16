// Only the real HTTP/SQL/Chromium acceptance suite needs this budget.
// Jasmine's per-spec deadlines and the fixture handshake remain independent.
module.exports = function (config) {
  config.set({
    basePath: '',
    frameworks: ['jasmine', '@angular-devkit/build-angular'],
    plugins: [
      require('karma-jasmine'),
      require('karma-chrome-launcher'),
      require('karma-jasmine-html-reporter'),
      require('karma-coverage'),
      require('@angular-devkit/build-angular/plugins/karma')
    ],
    client: { jasmine: { random: false }, clearContext: false },
    reporters: ['progress'],
    browsers: ['ChromeHeadless'],
    singleRun: true,
    captureTimeout: 120000,
    browserNoActivityTimeout: 120000,
    browserDisconnectTimeout: 10000,
    browserDisconnectTolerance: 0
  });
};
