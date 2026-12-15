// The VoxSpeech TurboModule: the Codegen binding of src/speech/NativeVoxSpeech.ts.
// It only forwards calls to VoxSpeechNative (VoxSpeechSystem.swift) and that
// object's events to JavaScript; the behavior is in VoxSpeechEngine.swift.

#import <React/RCTInvalidating.h>
#import <VoxTactaSpec/VoxTactaSpec.h>

// VoxTacta-Swift.h declares every Objective-C visible class of the app, also
// SceneDelegate, whose superclass it imports only as a Clang module; this
// Objective-C++ file does not use C++ modules, so it imports that header.
// React Native's own headers use its deprecated RCTRootView there: that
// warning, not ours, is silenced for this import only.
#pragma clang diagnostic push
#pragma clang diagnostic ignored "-Wdeprecated-declarations"
#import <React_RCTAppDelegate/RCTDefaultReactNativeFactoryDelegate.h>
#pragma clang diagnostic pop
#import "VoxTacta-Swift.h"

@interface VoxSpeech : NativeVoxSpeechSpecBase <NativeVoxSpeechSpec, RCTInvalidating>
@end

@implementation VoxSpeech {
  // Created by the first request. React Native also instantiates this class
  // as the module's provider (RCTModuleProviders); that instance receives no
  // calls and is never invalidated, so it must not own a speech service.
  // Used on the module's method queue only, where invalidate also runs.
  VoxSpeechNative *_speech;
  BOOL _invalidated;
}

+ (NSString *)moduleName
{
  return @"VoxSpeech";
}

+ (BOOL)requiresMainQueueSetup
{
  return NO;
}

- (VoxSpeechNative *)speech
{
  if (_speech == nil && !_invalidated) {
    __weak VoxSpeech *weakSelf = self;
    _speech = [[VoxSpeechNative alloc] initWithEventHandler:^(NSDictionary<NSString *, NSString *> *event) {
      [weakSelf emitOnSpeechEvent:event];
    }];
  }
  return _speech;
}

- (void)prepare:(NSString *)language preference:(NSString *)preference
{
  [[self speech] prepare:language preference:preference];
}

- (void)listVoices:(NSString *)language
           resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  [[self speech] listVoices:language completion:^(NSArray<NSDictionary<NSString *, NSString *> *> *voices) {
    resolve(voices);
  }];
}

- (void)voiceStatus:(NSString *)language preference:(NSString *)preference
            resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  [[self speech] voiceStatus:language preference:preference completion:^(NSString *status) {
    resolve(status);
  }];
}

- (void)speak:(NSString *)requestId text:(NSString *)text language:(NSString *)language preference:(NSString *)preference
    lowerPitch:(BOOL)lowerPitch preview:(BOOL)preview
{
  [[self speech] speak:requestId text:text language:language preference:preference
            lowerPitch:lowerPitch preview:preview];
}

- (void)stop:(NSString *)requestId
{
  // Before the first request there is nothing to stop.
  [_speech stop:requestId];
}

- (void)invalidate
{
  _invalidated = YES;
  [_speech invalidate];
}

- (std::shared_ptr<facebook::react::TurboModule>)getTurboModule:
    (const facebook::react::ObjCTurboModule::InitParams &)params
{
  return std::make_shared<facebook::react::NativeVoxSpeechSpecJSI>(params);
}

@end
