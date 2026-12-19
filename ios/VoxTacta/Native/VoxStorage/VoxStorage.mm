// The VoxStorage TurboModule: the Codegen binding of
// src/library/NativeVoxStorage.ts. It only forwards calls to VoxStorageNative
// (VoxStorageSystem.swift), which runs them in order on one process-wide
// queue, and resolves each promise with the result; no call rejects. The
// behavior is in VoxStorageEngine.swift.

#import <VoxTactaSpec/VoxTactaSpec.h>

// See VoxSpeech.mm: VoxTacta-Swift.h needs this header imported first, and
// its deprecation warning comes from React Native's own headers.
#pragma clang diagnostic push
#pragma clang diagnostic ignored "-Wdeprecated-declarations"
#import <React_RCTAppDelegate/RCTDefaultReactNativeFactoryDelegate.h>
#pragma clang diagnostic pop
#import "VoxTacta-Swift.h"

@interface VoxStorage : NSObject <NativeVoxStorageSpec>
@end

@implementation VoxStorage

+ (NSString *)moduleName
{
  return @"VoxStorage";
}

+ (BOOL)requiresMainQueueSetup
{
  return NO;
}

- (void)readLayout:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  [VoxStorageNative readLayout:^(NSDictionary *result) { resolve(result); }];
}

- (void)writeLayout:(NSString *)text resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  [VoxStorageNative writeLayout:text completion:^(NSDictionary *result) { resolve(result); }];
}

- (void)readWelcome:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  [VoxStorageNative readWelcome:^(NSDictionary *result) { resolve(result); }];
}

- (void)writeWelcome:(NSString *)text resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  [VoxStorageNative writeWelcome:text completion:^(NSDictionary *result) { resolve(result); }];
}

- (void)readAdaptive:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  [VoxStorageNative readAdaptive:^(NSDictionary *result) { resolve(result); }];
}

- (void)writeAdaptive:(NSString *)text resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  [VoxStorageNative writeAdaptive:text completion:^(NSDictionary *result) { resolve(result); }];
}

- (void)lastExport:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  [VoxStorageNative lastExport:^(NSDictionary *result) { resolve(result); }];
}

- (void)exportBackup:(NSString *)text metadata:(NSString *)metadata assets:(NSString *)assets resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  [VoxStorageNative exportBackup:text metadata:metadata assets:assets completion:^(NSDictionary *result) { resolve(result); }];
}

- (void)openBackup:(NSString *)token assets:(NSString *)assets resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  [VoxStorageNative openBackup:token assets:assets completion:^(NSDictionary *result) { resolve(result); }];
}

- (void)installBackup:(NSString *)token assets:(NSString *)assets targets:(NSString *)targets resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  [VoxStorageNative installBackup:token assets:assets targets:targets completion:^(NSDictionary *result) { resolve(result); }];
}

- (void)discardBackup:(NSString *)token resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  [VoxStorageNative discardBackup:token completion:^(NSDictionary *result) { resolve(result); }];
}

- (void)readDocuments:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  [VoxStorageNative readDocuments:^(NSDictionary *result) {
    resolve(result);
  }];
}

- (void)writeDocument:(NSString *)kind
                 text:(NSString *)text
              resolve:(RCTPromiseResolveBlock)resolve
               reject:(RCTPromiseRejectBlock)reject
{
  [VoxStorageNative writeDocument:kind
                             text:text
                       completion:^(NSDictionary *result) {
                         resolve(result);
                       }];
}

- (void)preserveDocument:(NSString *)kind
              evidenceId:(NSString *)evidenceId
                 resolve:(RCTPromiseResolveBlock)resolve
                  reject:(RCTPromiseRejectBlock)reject
{
  [VoxStorageNative preserveDocument:kind
                          evidenceId:evidenceId
                          completion:^(NSDictionary *result) {
                            resolve(result);
                          }];
}

- (void)inspectStore:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
  [VoxStorageNative inspectStore:^(NSDictionary *result) {
    resolve(result);
  }];
}

- (void)importImage:(NSString *)source
                 id:(NSString *)identifier
            resolve:(RCTPromiseResolveBlock)resolve
             reject:(RCTPromiseRejectBlock)reject
{
  [VoxStorageNative importImage:source id:identifier completion:^(NSDictionary *result) {
    resolve(result);
  }];
}

- (void)collectImages:(NSString *)keep
              resolve:(RCTPromiseResolveBlock)resolve
               reject:(RCTPromiseRejectBlock)reject
{
  [VoxStorageNative collectImages:keep completion:^(NSDictionary *result) {
    resolve(result);
  }];
}

- (NSString *)imagesDirectory
{
  return [VoxStorageNative imagesDirectory];
}

- (NSString *)generateIdentifier
{
  return [VoxStorageNative generateIdentifier];
}

- (std::shared_ptr<facebook::react::TurboModule>)getTurboModule:
    (const facebook::react::ObjCTurboModule::InitParams &)params
{
  return std::make_shared<facebook::react::NativeVoxStorageSpecJSI>(params);
}

@end
