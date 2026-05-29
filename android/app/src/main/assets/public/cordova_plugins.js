
  cordova.define('cordova/plugin_list', function(require, exports, module) {
    module.exports = [
      {
          "id": "cordova-plugin-file-opener2.FileOpener2",
          "file": "plugins/cordova-plugin-file-opener2/www/plugins.FileOpener2.js",
          "pluginId": "cordova-plugin-file-opener2",
        "clobbers": [
          "cordova.plugins.fileOpener2"
        ]
        },
      {
          "id": "org.awokenwell.proximity.proximity",
          "file": "plugins/org.awokenwell.proximity/www/proximity.js",
          "pluginId": "org.awokenwell.proximity",
        "clobbers": [
          "navigator.proximity"
        ]
        },
      {
          "id": "cordova-plugin-headsetdetection.HeadsetDetection",
          "file": "plugins/cordova-plugin-headsetdetection/www/HeadsetDetection.js",
          "pluginId": "cordova-plugin-headsetdetection",
        "clobbers": [
          "window.HeadsetDetection"
        ]
        }
    ];
    module.exports.metadata =
    // TOP OF METADATA
    {
      "cordova-plugin-file-opener2": "4.0.0",
      "cordova-plugin-headsetdetection": "3.0.0",
      "org.awokenwell.proximity": "0.2.1"
    };
    // BOTTOM OF METADATA
    });
    