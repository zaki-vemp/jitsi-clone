/* eslint-disable max-depth */
/* global APP, MeetHourJS, config, interfaceConfig */

import { BrowserDetection } from '@jitsi/js-utils';
import EventEmitter from 'events';
import i18next from 'i18next';
import { sha256 } from 'js-sha256';
import Logger from 'meet-hour-logger';
import moment from 'moment';

import {
    CHROME,
    FIREFOX,
    INTERNET_EXPLORER,
    OPERA,
    SAFARI
} from './browser';
import { openConnection } from './connection';
import { ENDPOINT_TEXT_MESSAGE_NAME } from './modules/API/constants';
import { AUDIO_ONLY_SCREEN_SHARE_NO_TRACK } from './modules/UI/UIErrors';
import AuthHandler from './modules/UI/authentication/AuthHandler';
import UIUtil from './modules/UI/util/UIUtil';
import mediaDeviceHelper from './modules/devices/mediaDeviceHelper';
import Recorder from './modules/recorder/Recorder';
import { createTaskQueue } from './modules/util/helpers';
import {
    createDeviceChangedEvent,
    createScreenSharingEvent,
    createStartSilentEvent,
    createTrackMutedEvent,
    sendAnalytics
} from './react/features/analytics';
import {
    maybeRedirectToWelcomePage,
    redirectToStaticPage,
    reloadWithStoredParams
} from './react/features/app/actions';
import {
    AVATAR_URL_COMMAND,
    DESIGNATION_COMMAND,
    EMAIL_COMMAND,
    ORGANIZATION_COMMAND,
    authStatusChanged,
    commonUserJoinedHandling,
    commonUserLeftHandling,
    conferenceFailed,
    conferenceJoinInProgress,
    conferenceJoined,
    conferenceLeft,
    conferenceSubjectChanged,
    conferenceTimestampChanged,
    conferenceUniqueIdSet,
    conferenceWillInit,
    conferenceWillJoin,
    conferenceWillLeave,
    dataChannelOpened,
    endpointMessageReceived,
    kickedOut,
    lockStateChanged,
    nonParticipantMessageReceived,
    onStartMutedPolicyChanged,
    p2pStatusChanged,
    sendLocalParticipant,
    updateConferenceCallEnded
} from './react/features/base/conference';
import { getConferenceOptions } from './react/features/base/conference/functions';
import { apiKEY } from './react/features/base/config/constants';
import getRoomName from './react/features/base/config/getRoomName';
import {
    checkAndNotifyForNewDevice,
    getAvailableDevices,
    getDefaultDeviceId,
    notifyCameraError,
    notifyMicError,
    setAudioOutputDeviceId,
    updateDeviceList
} from './react/features/base/devices';
import {
    MHConferenceErrors,
    MHConferenceEvents,
    MHConnectionErrors,
    MHConnectionEvents,
    MHMediaDevicesEvents,
    MHParticipantConnectionStatus,
    MHTrackErrors,
    MHTrackEvents,
    browser,
    isFatalMHConnectionError
} from './react/features/base/lib-meet-hour';
import {
    MEDIA_TYPE,
    getStartWithAudioMuted,
    getStartWithVideoMuted,
    isVideoMutedByUser,
    setAudioAvailable,
    setAudioMuted,
    setScreenshareMuted,
    setVideoAvailable,
    setVideoMuted
} from './react/features/base/media';
import { fetchApi } from './react/features/base/mtApi';
import {
    dominantSpeakerChanged,
    getLocalParticipant,
    getNormalizedDisplayName,
    getParticipantById,
    isLocalParticipantModerator,
    localParticipantConnectionStatusChanged,
    localParticipantRoleChanged,
    participantConnectionStatusChanged,
    participantDesignation,
    participantKicked,
    participantMutedUs,
    participantOrganization,
    participantPresenceChanged,
    participantRoleChanged,
    participantUpdated,
    updateRemoteParticipantFeatures
} from './react/features/base/participants';
import {
    getUserSelectedCameraDeviceId,
    updateSettings
} from './react/features/base/settings';
import {
    addLocalTrack,
    createLocalPresenterTrack,
    createLocalTracksF,
    destroyLocalTracks,
    getLocalDesktopTrack,
    getLocalMHAudioTrack,
    getLocalMHVideoTrack,
    getLocalTracks,
    getLocalVideoTrack,
    getLocalVideoTrackDesktop,
    isLocalCameraTrackMuted,
    isLocalTrackMuted,
    isUserInteractionRequiredForUnmute,
    replaceLocalTrack,
    trackAdded,
    trackMutedChanged,
    trackRemoved
} from './react/features/base/tracks';
import { isDomainWeborNative } from './react/features/base/util/checkOS';
import { downloadJSON } from './react/features/base/util/downloadJSON';
import { showDesktopPicker } from './react/features/desktop-picker';
import { appendSuffix } from './react/features/display-name';
import {
    maybeOpenFeedbackDialog,
    submitFeedback
} from './react/features/feedback';
import { selectParticipantInLargeVideo } from './react/features/large-video/actions.any';
import { setNoiseSuppressionEnabled } from './react/features/noise-suppression/actions';
import { getNoiseSuppressionEnabledOnStartup, isNoiseSuppressionEnabled, setNoiseSuppressionEnabledSetting } from './react/features/noise-suppression/functions';
import { NOTIFICATION_TIMEOUT_TYPE, showErrorNotification, showNotification, showWarningNotification } from './react/features/notifications';
import {
    mediaPermissionPromptVisibilityChanged,
    toggleSlowGUMOverlay
} from './react/features/overlay';
import { suspendDetected } from './react/features/power-monitor';
import {
    initPrejoin,
    isPrejoinPageEnabled,
    isPrejoinPageVisible,
    makePrecallTest
} from './react/features/prejoin';
import { stopLocalVideoRecording } from './react/features/recording/actions.any';
import LocalRecordingManager from './react/features/recording/components/Recording/LocalRecordingManager.web';
import { disableReceiver, stopReceiver } from './react/features/remote-control';
import { isScreenAudioShared } from './react/features/screen-share/functions';
import { toggleScreenshotCaptureEffect } from './react/features/screenshot-capture';
import { AudioMixerEffect } from './react/features/stream-effects/audio-mixer/AudioMixerEffect';
import { createPresenterEffect } from './react/features/stream-effects/presenter';
import { createRnnoiseProcessor } from './react/features/stream-effects/rnnoise';
import {
    sendWhiteBoardInstance,
    toogleEtherPad
} from './react/features/toolbox/actions.web';
import { transcriberJoined, transcriberLeft } from './react/features/transcribing/actions';
import { toggleTileView } from './react/features/video-layout';
import UIEvents from './service/UI/UIEvents';


// import { showModeratedNotification } from './react/features/av-moderation/actions';
// import { shouldShowModeratedNotification } from './react/features/av-moderation/functions';

const logger = Logger.getLogger(__filename);

const eventEmitter = new EventEmitter();

let room;
let connection;

/**
 * The promise is used when the prejoin screen is shown.
 * While the user configures the devices the connection can be made.
 *
 * @type {Promise<Object>}
 * @private
 */
let _connectionPromise;

/**
 * This promise is used for chaining mutePresenterVideo calls in order to avoid  calling GUM multiple times if it takes
 * a while to finish.
 *
 * @type {Promise<void>}
 * @private
 */
let _prevMutePresenterVideo = Promise.resolve();

/*
 * Logic to open a desktop picker put on the window global for
 * lib-meet-hour to detect and invoke
 */
window.MeetHourScreenObtainer = {
    openDesktopPicker(options, onSourceChoose) {
        APP.store.dispatch(showDesktopPicker(options, onSourceChoose));
    }
};

/**
 * Maps the names of the browsers from bowser to the internal names defined in
 * ./browsers.js.
 */
const bowserNameToJitsiName = {
    'Chrome': CHROME,
    'Chromium': CHROME,
    'Opera': OPERA,
    'Firefox': FIREFOX,
    'Internet Explorer': INTERNET_EXPLORER,
    'Safari': SAFARI
};

/**
 * Known custom conference commands.
 */
const commands = {
    AVATAR_URL: AVATAR_URL_COMMAND,
    CONFERENCE_SUBJECT: 'CONFERENCE_SUBJECT',
    CUSTOM_ROLE: 'custom-role',
    EMAIL: EMAIL_COMMAND,
    ETHERPAD: 'etherpad',
    SHARED_VIDEO: 'shared-video',
    DESIGNATION: 'designation',
    ORGANIZATION: 'organization',
    WHITEBOARD: 'genericiframe'
};

/**
 * Open Connection. When authentication failed it shows auth dialog.
 *
 * @param roomName - The room name to use.
 * @returns Promise<MHConnection>.
 */
function connect(roomName) {
    return openConnection({
        retry: true,
        roomName
    }).catch(err => {
        if (err === MHConnectionErrors.PASSWORD_REQUIRED) {
            // APP.UI.notifyTokenAuthFailed();
        } else {
            APP.UI.notifyConnectionFailed(err);
        }
        throw err;
    });
}

/**
 * Share data to other users.
 *
 * @param command - The command.
 * @param {string} value - New value.
 */
function sendData(command, value) {
    if (!room) {
        return;
    }

    room.removeCommand(command);
    room.sendCommand(command, { value });
}

/**
 * Get user nickname by user id.
 *
 * @param {string} id - User id.
 * @returns {string?} User nickname or undefined if user is unknown.
 */
function getDisplayName(id) {
    const participant = getParticipantById(APP.store.getState(), id);

    return participant && participant.name;
}

/**
 * Mute or unmute local audio stream if it exists.
 *
 * @param {boolean} muted - If audio stream should be muted or unmuted.
 */
function muteLocalAudio(muted) {
    APP.store.dispatch(setAudioMuted(muted));
}

/**
 * Mute or unmute local video stream if it exists.
 *
 * @param {boolean} muted - If video stream should be muted or unmuted.
 *
 */
function muteLocalVideo(muted) {
    APP.store.dispatch(setVideoMuted(muted));
}

/**
 * A queue for the async replaceLocalTrack action so that multiple audio
 * replacements cannot happen simultaneously. This solves the issue where
 * replaceLocalTrack is called multiple times with an oldTrack of null, causing
 * multiple local tracks of the same type to be used.
 *
 * @private
 * @type {Object}
 */
const _replaceLocalAudioTrackQueue = createTaskQueue();

/**
 * A task queue for replacement local video tracks. This separate queue exists
 * so video replacement is not blocked by audio replacement tasks in the queue
 * {@link _replaceLocalAudioTrackQueue}.
 *
 * @private
 * @type {Object}
 */
const _replaceLocalVideoTrackQueue = createTaskQueue();

/**
 *
 */
class ConferenceConnector {
    /**
     *
     */
    constructor(resolve, reject) {
        this._resolve = resolve;
        this._reject = reject;
        this.reconnectTimeout = null;
        room.on(
            MHConferenceEvents.CONFERENCE_JOINED,
            this._handleConferenceJoined.bind(this)
        );
        room.on(
            MHConferenceEvents.CONFERENCE_FAILED,
            this._onConferenceFailed.bind(this)
        );
    }

    /**
     *
     */
    _handleConferenceFailed(err) {
        this._unsubscribe();
        this._reject(err);
    }

    /**
     *
     */
    _onConferenceFailed(err, ...params) {
        APP.store.dispatch(conferenceFailed(room, err, ...params));
        logger.error('CONFERENCE FAILED:', err, ...params);

        switch (err) {
        case MHConferenceErrors.NOT_ALLOWED_ERROR: {
            // let's show some auth not allowed page
            APP.store.dispatch(
                    redirectToStaticPage('static/authError.html')
            );
            break;
        }

        // not enough rights to create conference
        case MHConferenceErrors.AUTHENTICATION_REQUIRED: {
            // Schedule reconnect to check if someone else created the room.
            this.reconnectTimeout = setTimeout(() => {
                APP.store.dispatch(conferenceWillJoin(room));
                room.join();
            }, 5000);

            // const { password }
            //     = APP.store.getState()['features/base/conference'];

            // APP.store.dispatch(openLobbyScreen());

            break;
        }

        case MHConferenceErrors.RESERVATION_ERROR: {
            const [ code, msg ] = params;

            APP.UI.notifyReservationError(code, msg);
            break;
        }

        case MHConferenceErrors.GRACEFUL_SHUTDOWN:
            APP.UI.notifyGracefulShutdown();
            break;

            // FIXME FOCUS_DISCONNECTED is a confusing event name.
            // What really happens there is that the library is not ready yet,
            // because Jicofo is not available, but it is going to give it another
            // try.
        case MHConferenceErrors.FOCUS_DISCONNECTED: {
            const [ focus, retrySec ] = params;

            APP.UI.notifyFocusDisconnected(focus, retrySec);
            break;
        }

        case MHConferenceErrors.FOCUS_LEFT:
        case MHConferenceErrors.ICE_FAILED:
        case MHConferenceErrors.VIDEOBRIDGE_NOT_AVAILABLE:
        case MHConferenceErrors.OFFER_ANSWER_FAILED:
            APP.store.dispatch(conferenceWillLeave(room));

            // FIXME the conference should be stopped by the library and not by
            // the app. Both the errors above are unrecoverable from the library
            // perspective.
            room.leave().then(() => connection.disconnect());
            break;

        case MHConferenceErrors.CONFERENCE_MAX_USERS:
            connection.disconnect();
            APP.UI.notifyMaxUsersLimitReached();
            break;

        case MHConferenceErrors.INCOMPATIBLE_SERVER_VERSIONS:
            APP.store.dispatch(reloadWithStoredParams());
            break;

        case MHConferenceErrors.PASSWORD_REQUIRED:
            // Password required error is handled by the room-lock middleware
            // Don't treat this as an unhandled error since it's expected behavior
            //  logger.info('Conference requires password - handled by room-lock middleware');
            break;

        default:
            this._handleConferenceFailed(err, ...params);
        }
    }

    /**
     *
     */
    _unsubscribe() {
        room.off(
            MHConferenceEvents.CONFERENCE_JOINED,
            this._handleConferenceJoined
        );
        room.off(
            MHConferenceEvents.CONFERENCE_FAILED,
            this._onConferenceFailed
        );
        if (this.reconnectTimeout !== null) {
            clearTimeout(this.reconnectTimeout);
        }
        AuthHandler.closeAuth();
    }

    /**
     *
     */
    _handleConferenceJoined() {
        this._unsubscribe();
        this._resolve();
    }

    /**
     *
     */
    connect() {
        room.join();
    }
}

/**
 * Disconnects the connection.
 *
 * @returns Resolved Promise. We need this in order to make the Promise.all
 * call in hangup() to resolve when all operations are finished.
 */
function disconnect() {
    const onDisconnected = () => {
        APP.API.notifyConferenceLeft(APP.conference.roomName);

        return Promise.resolve();
    };

    if (!connection) {
        return onDisconnected();
    }

    return connection.disconnect().then(onDisconnected, onDisconnected);
}

/**
 * Handles CONNECTION_FAILED events from lib-meet-hour.
 *
 * @param {MHConnectionError} error - The reported error.
 * @returns {void}
 * @private
 */
function _connectionFailedHandler(error) {
    if (isFatalMHConnectionError(error)) {
        APP.connection.removeEventListener(
            MHConnectionEvents.CONNECTION_FAILED,
            _connectionFailedHandler
        );
        if (room) {
            APP.store.dispatch(conferenceWillLeave(room));
            room.leave();
        }
    }
}

export default {
    /**
     * Flag used to delay modification of the muted status of local media tracks
     * until those are created (or not, but at that point it's certain that
     * the tracks won't exist).
     */
    _localTracksInitialized: false,

    isSharingScreen: false,

    /**
     * The local audio track (if any).
     * FIXME tracks from redux store should be the single source of truth.
     *
     * @type {MHLocalTrack|null}
     */
    localAudio: null,

    /**
     * The local presenter video track (if any).
     *
     * @type {MHLocalTrack|null}
     */
    localPresenterVideo: null,

    /**
     * The local video track (if any).
     * FIXME tracks from redux store should be the single source of truth, but
     * more refactoring is required around screen sharing ('localVideo' usages).
     *
     * @type {MHLocalTrack|null}
     */
    localVideo: null,

    /**
     * Returns an object containing a promise which resolves with the created tracks &
     * the errors resulting from that process.
     *
     * @returns {Promise<MHLocalTrack[]>, Object}
     */
    createInitialLocalTracks(options = {}) {
        const errors = {};

        // Always get a handle on the audio input device so that we have statistics (such as "No audio input" or
        // "Are you trying to speak?" ) even if the user joins the conference muted.
        const initialDevices = config.disableInitialGUM ? [] : [ 'audio' ];
        const requestedAudio = !config.disableInitialGUM;
        let requestedVideo = false;

        if (
            !config.disableInitialGUM
            && !options.startAudioOnly
        ) {
            initialDevices.push('video');
            requestedVideo = true;
        }

        if (!config.disableInitialGUM) {
            MeetHourJS.mediaDevices.addEventListener(
                MHMediaDevicesEvents.PERMISSION_PROMPT_IS_SHOWN,
                browserName =>
                    APP.store.dispatch(
                        mediaPermissionPromptVisibilityChanged(
                            true,
                            browserName
                        )
                    )
            );
        }

        MeetHourJS.mediaDevices.addEventListener(
            MHMediaDevicesEvents.SLOW_GET_USER_MEDIA,
            () => APP.store.dispatch(toggleSlowGUMOverlay(true))
        );

        let tryCreateLocalTracks;

        // On Electron there is no permission prompt for granting permissions. That's why we don't need to
        // spend much time displaying the overlay screen. If GUM is not resolved withing 15 seconds it will
        // probably never resolve.
        // For browsers, we use a more conservative timeout but with retry logic to handle network issues
        let timeout = browser.isElectron() ? 15000 : 45000; // Reduced from 60s to 45s for faster retries

        // Adjust timeout based on connection quality if available
        if (typeof navigator !== 'undefined' && navigator.connection) {
            // eslint-disable-next-line no-shadow
            const connection = navigator.connection;
            const effectiveType = connection.effectiveType;

            // Increase timeout for slower connections
            if (effectiveType === 'slow-2g' || effectiveType === '2g') {
                timeout = browser.isElectron() ? 20000 : 60000;

                //  logger.info('Slow connection detected, increasing timeout to', timeout);
            } else if (effectiveType === '3g') {
                timeout = browser.isElectron() ? 18000 : 50000;

                //  logger.info('3G connection detected, adjusting timeout to', timeout);
            }
        }

        // FIXME is there any simpler way to rewrite this spaghetti below ?
        if (options.startScreenSharing) {
            tryCreateLocalTracks = this._createDesktopTrack()
                .then(([ desktopStream ]) => {
                    if (!requestedAudio) {
                        return [ desktopStream ];
                    }

                    return createLocalTracksF({
                        devices: [ 'audio' ],
                        timeout,
                        firePermissionPromptIsShownEvent: true,
                        fireSlowPromiseEvent: true
                    })
                        .then(([ audioStream ]) => [ desktopStream, audioStream ])
                        .catch(error => {
                            errors.audioOnlyError = error;

                            return [ desktopStream ];
                        });
                })
                .catch(error => {
                    logger.error('Failed to obtain desktop stream', error);
                    errors.screenSharingError = error;

                    return requestedAudio
                        ? createLocalTracksF({
                            devices: [ 'audio' ],
                            timeout,
                            firePermissionPromptIsShownEvent: true,
                            fireSlowPromiseEvent: true
                        })
                        : [];
                })
                .catch(error => {
                    errors.audioOnlyError = error;

                    return [];
                });
        } else if (!requestedAudio && !requestedVideo) {
            // Resolve with no tracks
            tryCreateLocalTracks = Promise.resolve([]);
        } else {
            tryCreateLocalTracks = createLocalTracksF({
                devices: initialDevices,
                timeout,
                firePermissionPromptIsShownEvent: true,
                fireSlowPromiseEvent: true
            }, APP.store)
                .catch(err => {
                    if (requestedAudio && requestedVideo) {
                        // Try audio only...
                        errors.audioAndVideoError = err;

                        if (
                            err.name === MHTrackErrors.TIMEOUT
                            && !browser.isElectron()
                        ) {
                            // In this case we expect that the permission prompt is still visible. There is no point of
                            // executing GUM with different source. Also at the time of writting the following
                            // inconsistency have been noticed in some browsers - if the permissions prompt is visible
                            // and another GUM is executed the prompt does not change its content but if the user
                            // clicks allow the user action isassociated with the latest GUM call.
                            errors.audioOnlyError = err;
                            errors.videoOnlyError = err;

                            return [];
                        }

                        return createLocalTracksF({
                            devices: [ 'audio' ],
                            timeout,
                            firePermissionPromptIsShownEvent: true,
                            fireSlowPromiseEvent: true
                        });
                    } else if (requestedAudio && !requestedVideo) {
                        errors.audioOnlyError = err;

                        return [];
                    } else if (requestedVideo && !requestedAudio) {
                        errors.videoOnlyError = err;

                        return [];
                    }
                    logger.error('Should never happen');
                })
                .catch(err => {
                    // Log this just in case...
                    if (!requestedAudio) {
                        logger.error('The impossible just happened', err);
                    }
                    errors.audioOnlyError = err;

                    // Try video only...
                    return requestedVideo
                        ? createLocalTracksF({
                            devices: [ 'video' ],
                            firePermissionPromptIsShownEvent: true,
                            fireSlowPromiseEvent: true
                        })
                        : [];
                })
                .catch(err => {
                    // Log this just in case...
                    if (!requestedVideo) {
                        logger.error('The impossible just happened', err);
                    }
                    errors.videoOnlyError = err;

                    return [];
                });
        }

        // Hide the permissions prompt/overlay as soon as the tracks are
        // created. Don't wait for the connection to be made, since in some
        // cases, when auth is rquired, for instance, that won't happen until
        // the user inputs their credentials, but the dialog would be
        // overshadowed by the overlay.
        tryCreateLocalTracks.then(tracks => {
            APP.store.dispatch(toggleSlowGUMOverlay(false));
            APP.store.dispatch(mediaPermissionPromptVisibilityChanged(false));

            return tracks;
        });

        return {
            tryCreateLocalTracks,
            errors
        };
    },

    /**
     * Displays error notifications according to the state carried by {@code errors} object returned
     * by {@link createInitialLocalTracks}.
     *
     * @param {Object} errors - the errors (if any) returned by {@link createInitialLocalTracks}.
     *
     * @returns {void}
     * @private
     */
    _displayErrorsForCreateInitialLocalTracks(errors) {
        const {
            audioAndVideoError,
            audioOnlyError,
            screenSharingError,
            videoOnlyError
        } = errors;

        // FIXME If there will be microphone error it will cover any screensharing dialog, but it's still better than in
        // the reverse order where the screensharing dialog will sometimes be closing the microphone alert
        // ($.prompt.close(); is called). Need to figure out dialogs chaining to fix that.
        if (screenSharingError) {
            this._handleScreenSharingError(screenSharingError);
        }
        if (audioAndVideoError || audioOnlyError) {
            if (audioOnlyError || videoOnlyError) {
                // If both requests for 'audio' + 'video' and 'audio' only failed, we assume that there are some
                // problems with user's microphone and show corresponding dialog.
                APP.store.dispatch(notifyMicError(audioOnlyError));
                APP.store.dispatch(notifyCameraError(videoOnlyError));
            } else {
                // If request for 'audio' + 'video' failed, but request for 'audio' only was OK, we assume that we had
                // problems with camera and show corresponding dialog.
                APP.store.dispatch(notifyCameraError(audioAndVideoError));
            }
        }
    },

    /**
     * Creates local media tracks and connects to a room. Will show error
     * dialogs in case accessing the local microphone and/or camera failed. Will
     * show guidance overlay for users on how to give access to camera and/or
     * microphone.
     *
     * @param {string} roomName
     * @param {Object} options
     * @param {boolean} options.startAudioOnly=false - If <tt>true</tt> then
     * only audio track will be created and the audio only mode will be turned
     * on.
     * @param {boolean} options.startScreenSharing=false - If <tt>true</tt>
     * should start with screensharing instead of camera video.
     * @param {boolean} options.startWithAudioMuted - Will start the conference
     * without any audio tracks.
     * @param {boolean} options.startWithVideoMuted - Will start the conference
     * without any video tracks.
     * @returns {Promise.<MHLocalTrack[], MHConnection>}
     */
    createInitialLocalTracksAndConnect(roomName, options = {}) {
        const { tryCreateLocalTracks, errors }
            = this.createInitialLocalTracks(options);

        return Promise.all([ tryCreateLocalTracks, connect(roomName) ]).then(
            ([ tracks, con ]) => {
                this._displayErrorsForCreateInitialLocalTracks(errors);

                return [ tracks, con ];
            }
        );
    },

    startConference(con, tracks) {
        tracks.forEach(track => {
            if (
                (track.isAudioTrack() && this.isLocalAudioMuted())
                || (track.isVideoTrack() && this.isLocalVideoMuted())
            ) {
                const mediaType = track.getType();

                sendAnalytics(createTrackMutedEvent(mediaType, 'initial mute'));
                track.mute();
            }
        });
        logger.log(`Initialized with ${tracks.length} local tracks`);

        this._localTracksInitialized = true;
        con.addEventListener(
            MHConnectionEvents.CONNECTION_FAILED,
            _connectionFailedHandler
        );
        APP.connection = connection = con;

        this._createRoom(tracks);

        // if user didn't give access to mic or camera or doesn't have
        // them at all, we mark corresponding toolbar buttons as muted,
        // so that the user can try unmute later on and add audio/video
        // to the conference
        if (!tracks.find(t => t.isAudioTrack())) {
            this.setAudioMuteStatus(true);
        }

        if (!tracks.find(t => t.isVideoTrack())) {
            this.setVideoMuteStatus(true);
        }

        if (config.iAmRecorder) {
            this.recorder = new Recorder();
        }

        if (config.startSilent) {
            sendAnalytics(createStartSilentEvent());
            APP.store.dispatch(
                showNotification({
                    descriptionKey: 'notify.startSilentDescription',
                    titleKey: 'notify.startSilentTitle'
                })
            );
        }

        // XXX The API will take care of disconnecting from the XMPP
        // server (and, thus, leaving the room) on unload.
        return new Promise((resolve, reject) => {
            new ConferenceConnector(resolve, reject).connect();
        });
    },

    /**
     * Open new connection and join the conference when prejoin page is not enabled.
     * If prejoin page is enabled open an new connection in the background
     * and create local tracks.
     *
     * @param {{ roomName: string }} roomName
     *
     */
    prejoinConnect(roomName) {
        _connectionPromise = connect(roomName).then(c => {
            // we want to initialize it early, in case of errors to be able
            // to gather logs
            APP.connection = c;

            return c;
        });
    },

    /**
     * Open new connection and join the conference when prejoin page is not enabled.
     * If prejoin page is enabled open an new connection in the background
     * and create local tracks.
     *
     * @param {{ roomName: string }} options
     * @returns {Promise}
     */
    async init({ roomName }) {
        const initialOptions = {
            startAudioOnly: config?.startAudioOnly,
            startScreenSharing: config.startScreenSharing,
            startWithAudioMuted:
                getStartWithAudioMuted(APP.store.getState())
                || config.startSilent
                || isUserInteractionRequiredForUnmute(APP.store.getState()),
            startWithVideoMuted:
                getStartWithVideoMuted(APP.store.getState())
                || isUserInteractionRequiredForUnmute(APP.store.getState())
        };

        this.roomName = roomName;

        try {
            // Initialize the device list first. This way, when creating tracks
            // based on preferred devices, loose label matching can be done in
            // cases where the exact ID match is no longer available, such as
            // when the camera device has switched USB ports.
            // when in startSilent mode we want to start with audio muted
            await this._initDeviceList();
        } catch (error) {
            logger.warn('initial device list initialization failed', error);
        }

        if (isPrejoinPageEnabled(APP.store.getState())) {
            // _connectionPromise = connect(roomName).then(c => {
            //     // we want to initialize it early, in case of errors to be able
            //     // to gather logs
            //     APP.connection = c;

            //     return c;
            // });

            APP.store.dispatch(makePrecallTest(this._getConferenceOptions()));

            const { tryCreateLocalTracks, errors }
                = this.createInitialLocalTracks(initialOptions);
            const tracks = await tryCreateLocalTracks;

            // Initialize device list a second time to ensure device labels
            // get populated in case of an initial gUM acceptance; otherwise
            // they may remain as empty strings.
            this._initDeviceList(true);

            if (isPrejoinPageVisible(APP.store.getState())) {
                return APP.store.dispatch(initPrejoin(tracks, errors));
            }

            logger.debug(
                'Prejoin screen no longer displayed at the time when tracks were created'
            );

            this._displayErrorsForCreateInitialLocalTracks(errors);

            return this._setLocalAudioVideoStreams(tracks);
        }

        const [ tracks, con ] = await this.createInitialLocalTracksAndConnect(
            roomName,
            initialOptions
        );

        let localTracks = tracks;

        this._initDeviceList(true);

        if (initialOptions.startWithAudioMuted) {
            localTracks = localTracks.filter(track => track.getType() !== MEDIA_TYPE.AUDIO);
        }

        return this.startConference(con, localTracks);
    },

    /**
     * Joins conference after the tracks have been configured in the prejoin screen.
     *
     * @param {Object[]} tracks - An array with the configured tracks.
     * @returns {Promise}
     */
    async prejoinStart(tracks) {
        const con = await _connectionPromise;

        return this.startConference(con, tracks);
    },

    /**
     * Check if id is id of the local user.
     *
     * @param {string} id - Id to check.
     * @returns {boolean}
     */
    isLocalId(id) {
        return this.getMyUserId() === id;
    },

    /**
     * Tells whether the local video is muted or not.
     *
     * @returns {boolean}
     */
    isLocalVideoMuted() {
        // If the tracks are not ready, read from base/media state
        return this._localTracksInitialized
            ? isLocalCameraTrackMuted(
                  APP.store.getState()['features/base/tracks']
            )
            : isVideoMutedByUser(APP.store);
    },

    /**
     * Verify if there is an ongoing system audio sharing session and apply to the provided track
     * as a AudioMixer effect.
     *
     * @param {*} localAudioTrack - track to which system audio track will be applied as an effect, most likely
     * microphone local audio track.
     */
    async _maybeApplyAudioMixerEffect(localAudioTrack) {

        // At the time of writing this comment there were two separate flows for toggling screen-sharing
        // and system audio sharing, the first is the legacy method using the functionality from conference.js
        // the second is used when both sendMultipleVideoStreams and sourceNameSignaling flags are set to true.
        // The second flow uses functionality from base/conference/middleware.web.js.
        // We check if system audio sharing was done using the first flow by verifying this._desktopAudioStream and
        // for the second by checking 'features/screen-share' state.
        const { desktopAudioTrack } = APP.store.getState()['features/screen-share'];
        const currentDesktopAudioTrack = this._desktopAudioStream || desktopAudioTrack;

        // If system audio is already being sent, mix it with the provided audio track.
        if (currentDesktopAudioTrack) {
            // In case system audio sharing was done in the absence of an initial mic audio track, there is no
            // AudioMixerEffect so we have to remove system audio track from the room before setting it as an effect.
            await room.replaceTrack(currentDesktopAudioTrack, null);
            this._mixerEffect = new AudioMixerEffect(currentDesktopAudioTrack);
            logger.debug('Mixing new audio track with existing screen audio track.');
            await localAudioTrack.setEffect(this._mixerEffect);
        }
    },

    /**
     * Simulates toolbar button click for audio mute. Used by shortcuts and API.
     *
     * @param {boolean} mute - True for mute and false for unmute.
     * @param {boolean} [showUI] - When set to false will not display any error
     * dialogs in case of media permissions error.
     */
    muteAudio(mute, showUI = true) {
        if (!mute && isUserInteractionRequiredForUnmute(APP.store.getState())) {
            logger.error('Unmuting audio requires user interaction');

            return;
        }

        // Not ready to modify track's state yet
        if (!this._localTracksInitialized) {
            // This will only modify base/media.audio.muted which is then synced
            // up with the track at the end of local tracks initialization.
            muteLocalAudio(mute);
            this.setAudioMuteStatus(mute);

            return;
        } else if (this.isLocalAudioMuted() === mute) {
            // NO-OP
            return;
        }

        if (!this.localAudio && !mute) {
            const maybeShowErrorDialog = error => {
                showUI && APP.store.dispatch(notifyMicError(error));
            };

            createLocalTracksF({ devices: [ 'audio' ] })
              .then(([ audioTrack ]) => audioTrack)
              .catch(error => {
                  maybeShowErrorDialog(error);

                  // Rollback the audio muted status by using null track
                  return null;
              })
              .then(audioTrack => {
                  if (audioTrack) {
                      return this.useAudioStream(audioTrack);
                  }
              });
        } else {
            muteLocalAudio(mute);
        }
    },

    /**
     * Returns whether local audio is muted or not.
     *
     * @returns {boolean}
     */
    isLocalAudioMuted() {
        // If the tracks are not ready, read from base/media state
        return this._localTracksInitialized
            ? isLocalTrackMuted(
                  APP.store.getState()['features/base/tracks'],
                  MEDIA_TYPE.AUDIO
            )
            : Boolean(APP.store.getState()['features/base/media'].audio.muted);
    },

    /**
     * Simulates toolbar button click for audio mute. Used by shortcuts
     * and API.
     *
     * @param {boolean} [showUI] - When set to false will not display any error
     * dialogs in case of media permissions error.
     */
    toggleAudioMuted(showUI = true) {
        this.muteAudio(!this.isLocalAudioMuted(), showUI);
    },

    /**
     * Simulates toolbar button click for presenter video mute. Used by
     * shortcuts and API.
     *
     * @param mute - True for mute and false for unmute.
     * @param {boolean} [showUI] - When set to false will not display any error
     * dialogs in case of media permissions error.
     */
    async mutePresenter(mute, showUI = true) {
        const maybeShowErrorDialog = error => {
            showUI && APP.store.dispatch(notifyCameraError(error));
        };

        if (mute) {
            try {
                await this.localVideo.setEffect(undefined);
            } catch (err) {
                logger.error('Failed to remove the presenter effect', err);
                maybeShowErrorDialog(err);
            }
        } else {
            try {
                await this.localVideo.setEffect(
                    await this._createPresenterStreamEffect()
                );
            } catch (err) {
                logger.error('Failed to apply the presenter effect', err);
                maybeShowErrorDialog(err);
            }
        }
    },

    /**
     * Simulates toolbar button click for video mute. Used by shortcuts and API.
     *
     * @param mute - True for mute and false for unmute.
     * @param {boolean} [showUI] - When set to false will not display any error
     * dialogs in case of media permissions error.
     */
    muteVideo(mute, showUI = true) {
        const state = APP.store.getState();

        if (!mute && isUserInteractionRequiredForUnmute(APP.store.getState())) {
            logger.error('Unmuting video requires user interaction');

            return;
        }

        if (this.isSharingScreen) {
            // Chain _mutePresenterVideo calls
            _prevMutePresenterVideo = _prevMutePresenterVideo.then(() =>
                this._mutePresenterVideo(mute)
            );

            return;
        }

        // If not ready to modify track's state yet adjust the base/media
        if (!this._localTracksInitialized) {
            // This will only modify base/media.video.muted which is then synced
            // up with the track at the end of local tracks initialization.
            muteLocalVideo(mute);
            this.setVideoMuteStatus(mute);

            return;
        } else if (this.isLocalVideoMuted() === mute) {
            // NO-OP
            return;
        }

        if (
            (!this.localVideo && !mute)
            || (this.localVideo
                && isLocalParticipantModerator(state)
                && mute === false)
        ) {
            const maybeShowErrorDialog = error => {
                showUI && APP.store.dispatch(notifyCameraError(error));
            };

            // Try to create local video if there wasn't any.
            // This handles the case when user joined with no video
            // (dismissed screen sharing screen or in audio only mode), but
            // decided to add it later on by clicking on muted video icon or
            // turning off the audio only mode.
            //
            // FIXME when local track creation is moved to react/redux
            // it should take care of the use case described above
            createLocalTracksF({ devices: [ 'video' ] })
                .then(([ videoTrack ]) => videoTrack)
                .catch(error => {
                    // FIXME should send some feedback to the API on error ?
                    maybeShowErrorDialog(error);

                    // Rollback the video muted status by using null track
                    return null;
                })
                .then(videoTrack => {
                    logger.debug(
                        `muteVideo: calling useVideoStream for track: ${videoTrack}`
                    );
                    if (videoTrack) {
                        return this.useVideoStream(videoTrack);
                    }
                });
        } else {
            // FIXME show error dialog if it fails (should be handled by react)
            muteLocalVideo(mute);
        }
    },

    /**
     * Simulates toolbar button click for video mute. Used by shortcuts and API.
     *
     * @param {boolean} [showUI] - When set to false will not display any error
     * dialogs in case of media permissions error.
     */
    toggleVideoMuted(showUI = true) {
        this.muteVideo(!this.isLocalVideoMuted(), showUI);
    },

    /**
     * Retrieve list of ids of conference participants (without local user).
     *
     * @returns {string[]}
     */
    listMembersIds() {
        return room.getParticipants().map(p => p.getId());
    },

    /**
     * Checks whether the participant identified by id is a moderator.
     *
     * @id id to search for participant
     * @returns {boolean} Whether the participant is moderator.
     */
    isParticipantModerator(id) {
        const user = room.getParticipantById(id);

        return user && user.isModerator();
    },

    /** ........
     * Retrieve list of conference participants (without local user).
     *
     * @returns {MHParticipant[]}
     *
     * NOTE: Used by meet-hour-torture!
     */
    listMembers() {
        return room.getParticipants();
    },

    get membersCount() {
        return room.getParticipants().length + 1;
    },

    /**
     * Returns true if the callstats integration is enabled, otherwise returns
     * false.
     *
     * @returns True if the callstats integration is enabled, otherwise returns
     * false.
     */
    isCallstatsEnabled() {
        return room && room.isCallstatsEnabled();
    },

    /**
     * Sends the given feedback through CallStats if enabled.
     *
     * @param overallFeedback - An integer between 1 and 5 indicating the
     * user feedback.
     * @param detailedFeedback - Detailed feedback from the user. Not yet used.
     */
    sendFeedback(overallFeedback, detailedFeedback) {
        return room.sendFeedback(overallFeedback, detailedFeedback);
    },

    /**
     * Get speaker stats that track total dominant speaker time.
     *
     * @returns {Object} A hash with keys being user ids and values being the
     * library's SpeakerStats model used for calculating time as dominant
     * speaker.
     */
    getSpeakerStats() {
        return room.getSpeakerStats();
    },

    /**
     * Returns the connection times stored in the library.
     */
    getConnectionTimes() {
        return room.getConnectionTimes();
    },

    // used by torture currently
    isJoined() {
        return room && room.isJoined();
    },
    getConnectionState() {
        return room && room.getConnectionState();
    },

    /**
     * Obtains current P2P ICE connection state.
     *
     * @returns {string|null} ICE connection state or <tt>null</tt> if there's no
     * P2P connection.
     */
    getP2PConnectionState() {
        return room && room.getP2PConnectionState();
    },

    /** ........
     * Starts P2P (for tests only)
     *
     * @private
     */
    _startP2P() {
        try {
            room && room.startP2PSession();
        } catch (error) {
            logger.error('Start P2P failed', error);
            throw error;
        }
    },

    /** ........
     * Stops P2P (for tests only)
     *
     * @private
     */
    _stopP2P() {
        try {
            room && room.stopP2PSession();
        } catch (error) {
            logger.error('Stop P2P failed', error);
            throw error;
        }
    },

    /**
     * Checks whether or not our connection is currently in interrupted and
     * reconnect attempts are in progress.
     *
     * @returns {boolean} True if the connection is in interrupted state or
     * false otherwise.
     */
    isConnectionInterrupted() {
        return room.isConnectionInterrupted();
    },

    /**
     * Obtains the local display name.
     *
     * @returns {string|undefined}
     */
    getLocalDisplayName() {
        return getDisplayName(this.getMyUserId());
    },

    /**
     * Finds MHParticipant for given id.
     *
     * @param {string} id - Participant's identifier(MUC nickname).
     *
     * @returns {MHParticipant|null} Participant instance for given id or
     * null if not found.
     */
    getParticipantById(id) {
        return room ? room.getParticipantById(id) : null;
    },

    /**
     * Gets the display name foe the <tt>MHParticipant</tt> identified by
     * the given <tt>id</tt>.
     *
     * @param id - {string} The participant's id(MUC nickname/JVB endpoint id).
     *
     * @returns {string} The participant's display name or the default string if
     * absent.
     */
    getParticipantDisplayName(id) {
        const displayName = getDisplayName(id);

        if (displayName) {
            return displayName;
        }
        if (APP.conference.isLocalId(id)) {
            return APP.translation.generateTranslationHTML(
                interfaceConfig.DEFAULT_LOCAL_DISPLAY_NAME
            );
        }

        return interfaceConfig.DEFAULT_REMOTE_DISPLAY_NAME;
    },

    getMyUserId() {
        return room && room.myUserId();
    },

    /**
     * Will be filled with values only when config.debug is enabled.
     * Its used by torture to check audio levels.
     */
    audioLevelsMap: {},

    /** ........
     * Returns the stored audio level (stored only if config.debug is enabled)
     *
     * @param id the id for the user audio level to return (the id value is
     *          returned for the participant using getMyUserId() method)
     */
    getPeerSSRCAudioLevel(id) {
        return this.audioLevelsMap[id];
    },

    /**
     * @returns {number} The number of participants in the conference with at
     * least one track.
     */
    getNumberOfParticipantsWithTracks() {
        return room.getParticipants().filter(p => p.getTracks().length > 0)
            .length;
    },

    /**
     * Returns the stats.
     */
    getStats() {
        return room.connectionQuality.getStats();
    },

    // end used by torture

    /**
     * Download logs, a function that can be called from console while
     * debugging.
     *
     * @param filename - (optional) specify target filename.
     */
    saveLogs(filename = 'meetlog.json') {
        // this can be called from console and will not have reference to this
        // that's why we reference the global var
        const logs = APP.connection.getLogs();

        downloadJSON(logs, filename);
    },

    /**
     * Download app state, a function that can be called from console while debugging.
     * @param filename (optional) specify target filename
     */
    saveState(filename = 'meet-state.json') {
        downloadJSON(APP.store.getState(), filename);
    },

    /**
     * Exposes a Command(s) API on this instance. It is necessitated by (1) the
     * desire to keep room private to this instance and (2) the need of other
     * modules to send and receive commands to and from participants.
     * Eventually, this instance remains in control with respect to the
     * decision whether the Command(s) API of room (i.e. Lib-meet-hour's
     * MHConference) is to be used in the implementation of the Command(s)
     * API of this instance.
     */
    commands: {
        /**
         * Known custom conference commands.
         */
        defaults: commands,

        /**
         * Receives notifications from other participants about commands aka
         * custom events (sent by sendCommand or sendCommandOnce methods).
         *
         * @param command - {String} The name of the command.
         * @param handler - {Function} Handler for the command.
         */
        addCommandListener() {
            // eslint-disable-next-line prefer-rest-params
            room.addCommandListener(...arguments);
        },

        /**
         * Removes command.
         *
         * @param name - {String} The name of the command.
         */
        removeCommand() {
            // eslint-disable-next-line prefer-rest-params
            room.removeCommand(...arguments);
        },

        /**
         * Sends command.
         *
         * @param name - {String} The name of the command.
         * @param values - {Object} With keys and values that will be sent.
         */
        sendCommand() {
            // eslint-disable-next-line prefer-rest-params
            room.sendCommand(...arguments);
        },

        /**
         * Sends command one time.
         *
         * @param name - {String} The name of the command.
         * @param values - {Object} With keys and values that will be sent.
         */
        sendCommandOnce() {
            // eslint-disable-next-line prefer-rest-params
            room.sendCommandOnce(...arguments);
        }
    },

    /**
     * Used by the Breakout Rooms feature to join a breakout room or go back to the main room.
     */
    async joinRoom(roomName, options) {
        APP.UI.start();
        APP.store.dispatch(conferenceWillInit());

        // Restore initial state.
        this._localTracksInitialized = false;
        this.isSharingScreen = false;
        this.roomName = roomName;

        const { tryCreateLocalTracks, errors } = this.createInitialLocalTracks(options);
        const localTracks = await tryCreateLocalTracks;

        this._displayErrorsForCreateInitialLocalTracks(errors);
        localTracks.forEach(track => {
            if ((track.isAudioTrack() && this.isLocalAudioMuted())
                || (track.isVideoTrack() && this.isLocalVideoMuted())) {
                track.mute();
            }
        });

        this._createRoom(localTracks);

        return new Promise((resolve, reject) => {
            new ConferenceConnector(resolve, reject, this).connect();
        });
    },

    _createRoom(localTracks) {
        // room = connection.initMHConference(
        //     APP.conference.roomName,
        //     this._getConferenceOptions()
        // );
        room = APP.connection.initMHConference(APP.conference.roomName, this._getConferenceOptions());


        APP.store.dispatch(conferenceWillJoin(room));

        // Filter out the tracks that are muted.
        const tracks = localTracks.filter(track => !track.isMuted());

        this._setLocalAudioVideoStreams(tracks);
        this._room = room; // FIXME do not use this

        sendLocalParticipant(APP.store, room);

        this._setupListeners();
    },

    /**
     * Sets local video and audio streams.
     *
     * @param {MHLocalTrack[]} tracks=[]
     * @returns {Promise[]}
     * @private
     */
    _setLocalAudioVideoStreams(tracks = []) {
        return tracks.map(track => {
            if (track.isAudioTrack()) {
                if (track) {
                    return this.useAudioStream(track);
                }
            } else if (track.isVideoTrack()) {
                logger.debug(
                    `_setLocalAudioVideoStreams is calling useVideoStream with track: ${track}`
                );
                if (track) {
                    return this.useVideoStream(track);
                }
            }

            logger.error('Ignored not an audio nor a video track: ', track);

            return Promise.resolve();
        });
    },

    _getConferenceOptions() {
        const options = getConferenceOptions(APP.store.getState());

        options.createVADProcessor = createRnnoiseProcessor;

        return options;
    },

    /**
     * Start using provided video stream.
     * Stops previous video stream.
     * @param {MHLocalTrack} newTrack - new track to use or null
     * @returns {Promise}
     */
    useVideoStream(newTrack) {
        logger.debug(`useVideoStream: ${newTrack}`);

        return new Promise((resolve, reject) => {
            _replaceLocalVideoTrackQueue.enqueue(onFinish => {
                const state = APP.store.getState();

                // When the prejoin page is displayed localVideo is not set
                // so just replace the video track from the store with the new one.
                if (isPrejoinPageVisible(state)) {
                    const oldTrack = getLocalMHVideoTrack(state);

                    logger.debug(
                        `useVideoStream on the prejoin screen: Replacing ${oldTrack} with ${newTrack}`
                    );

                    return APP.store
                        .dispatch(replaceLocalTrack(oldTrack, newTrack))
                        .then(resolve)
                        .catch(error => {
                            logger.error(
                                `useVideoStream failed on the prejoin screen: ${error}`
                            );
                            reject(error);
                        })
                        .then(onFinish);
                }

                logger.debug(
                    `useVideoStream: Replacing ${this.localVideo} with ${newTrack}`
                );
                APP.store
                    .dispatch(
                        replaceLocalTrack(this.localVideo, newTrack, room)
                    )
                    .then(() => {
                        this.localVideo = newTrack;
                        this._setSharingScreen(newTrack);
                        if (newTrack) {
                            APP.UI.addLocalVideoStream(newTrack);
                        }
                        this.setVideoMuteStatus(this.isLocalVideoMuted());
                    })
                    .then(resolve)
                    .catch(error => {
                        logger.error(`useVideoStream failed: ${error}`);
                        reject(error);
                    })
                    .then(onFinish);
            });
        });
    },


    /**
     * Start using provided audio stream.
     * Stops previous audio stream.
     * @param {MHLocalTrack} newTrack - new track to use or null
     * @returns {Promise}
     */
    useAudioStream(newTrack) {
        return new Promise((resolve, reject) => {
            _replaceLocalAudioTrackQueue.enqueue(onFinish => {
                const state = APP.store.getState();

                // When the prejoin page is displayed localAudio is not set
                // so just replace the audio track from the store with the new one.
                if (isPrejoinPageVisible(state)) {
                    const oldTrack = getLocalMHAudioTrack(state);

                    return APP.store
                        .dispatch(replaceLocalTrack(oldTrack, newTrack))
                        .then(resolve)
                        .catch(reject)
                        .then(onFinish);
                }

                APP.store
                    .dispatch(
                        replaceLocalTrack(this.localAudio, newTrack, room)
                    )
                    .then(async () => {
                        this.localAudio = newTrack;
                        this.setAudioMuteStatus(this.isLocalAudioMuted());

                        if (newTrack) {
                            await this._maybeApplyAudioMixerEffect(newTrack);
                        }
                    })
                    .then(resolve)
                    .catch(reject)
                    .then(onFinish);
            });
        });
    },

    /**
     * Start using provided video stream.
     * Stops previous video stream.
     *
     * @param {MHLocalTrack} newTrack - New track to use or null.
     * @returns {Promise}
     */
    useScreenShareVideoStream(newTrack) {
        logger.debug(`useScreenShareVideoStream: ${newTrack}`, newTrack);

        return new Promise((resolve, reject) => {
            _replaceLocalVideoTrackQueue.enqueue(onFinish => {
                const state = APP.store.getState();
                const oldTrack = getLocalMHVideoTrack(state);
                const localScreenshare = getLocalDesktopTrack(state['features/base/tracks']);


                logger.debug(`useScreenShareVideoStream: Replacing ${oldTrack} with ${newTrack}`);

                // if (oldTrack === newTrack || (!oldTrack && !newTrack)) {
                //     resolve();
                //     onFinish();

                //     return;
                // }


                // Add the track to the conference if there is no existing track, replace it otherwise.
                const trackAction = this.isSharingScreen && localScreenshare
                    ? setScreenshareMuted(true)
                    : localScreenshare ? replaceLocalTrack(localScreenshare.mhTrack, newTrack, room) : addLocalTrack(newTrack);

                APP.store.dispatch(trackAction)
                    .then(() => {
                        // this.setVideoMuteStatus();
                        this.localVideo = newTrack;
                        this._setSharingScreen(newTrack);
                        if (newTrack) {
                            APP.UI.addLocalVideoStream(newTrack);
                        }
                        this.setVideoMuteStatus(this.isLocalVideoMuted());
                    })
                    .then(resolve)
                    .catch(error => {
                        logger.error(`useScreenShareVideoStream failed: ${error}`);
                        reject(error);
                    })
                    .then(onFinish);
            });
        });
    },

    /**
     * Sets `this.isSharingScreen` depending on provided video stream.
     * In case new screen sharing status is not equal previous one
     * it updates desktop sharing buttons in UI
     * and notifies external application.
     *
     * @param {MHLocalTrack} [newStream] - New stream to use or null.
     * @private
     * @returns {void}
     */
    _setSharingScreen(newStream) {
        const wasSharingScreen = this.isSharingScreen;

        this.isSharingScreen = newStream && newStream.videoType === 'desktop' && !newStream.muted;

        if (wasSharingScreen !== this.isSharingScreen) {
            const details = {};

            if (this.isSharingScreen) {
                details.sourceType = newStream.sourceType;
            }

            APP.API.notifyScreenSharingStatusChanged(
                this.isSharingScreen,
                details
            );
        }
    },

    /**
     * Start using provided audio stream.
     * Stops previous audio stream.
     * @param {MHLocalTrack} newTrack - new track to use or null
     * @returns {Promise}
     */
    // useAudioStream(newTrack) {
    //     return new Promise((resolve, reject) => {
    //         _replaceLocalAudioTrackQueue.enqueue(onFinish => {
    //             const state = APP.store.getState();

    //             // When the prejoin page is displayed localAudio is not set
    //             // so just replace the audio track from the store with the new one.
    //             if (isPrejoinPageVisible(state)) {
    //                 const oldTrack = getLocalMHAudioTrack(state);

    //                 return APP.store
    //                     .dispatch(replaceLocalTrack(oldTrack, newTrack))
    //                     .then(resolve)
    //                     .catch(reject)
    //                     .then(onFinish);
    //             }

    //             APP.store
    //                 .dispatch(
    //                     replaceLocalTrack(this.localAudio, newTrack, room)
    //                 )
    //                 .then(async () => {
    //                     this.localAudio = newTrack;
    //                     this.setAudioMuteStatus(this.isLocalAudioMuted());

    //                     // Apply AudioMixerEffect if needed
    //                     if (newTrack) {
    //                         await this._maybeApplyAudioMixerEffect(newTrack);
    //                     }
    //                 })
    //                 .then(resolve)
    //                 .catch(reject)
    //                 .then(onFinish);
    //         });
    //     });
    // },

    /**
     * Returns whether or not the conference is currently in audio only mode.
     *
     * @returns {boolean}
     */
    isAudioOnly() {
        return Boolean(APP.store.getState()['features/base/audio-only'].enabled);
    },

    videoSwitchInProgress: false,

    /**
     * This fields stores a handler which will create a Promise which turns off
     * the screen sharing and restores the previous video state (was there
     * any video, before switching to screen sharing ? Was it muted ?).
     *
     * Once called this fields is cleared to <tt>null</tt>.
     * @type {Function|null}
     */
    _untoggleScreenSharing: null,

    /**
     * Creates a Promise which turns off the screen sharing and restores
     * the previous state described by the arguments.
     *
     * This method is bound to the appropriate values, after switching to screen
     * sharing and stored in {@link _untoggleScreenSharing}.
     *
     * @param {boolean} didHaveVideo - Indicates if there was a camera video being
     * used, before switching to screen sharing.
     * @param {boolean} wasVideoMuted - Indicates if the video was muted, before
     * switching to screen sharing.
     * @returns {Promise} Resolved after the screen sharing is turned off, or
     * rejected with some error (no idea what kind of error, possible GUM error)
     * in case it fails.
     * @private
     */
    async _turnScreenSharingOff(didHaveVideo) {
        this._untoggleScreenSharing = null;
        this.videoSwitchInProgress = true;

        APP.store.dispatch(stopReceiver());

        const { partId } = APP.store.getState()['features/genericiframe'];
        const participants = APP.store.getState()['features/base/participants'];
        const participantsD = participants.filter(i => i.local === true);
        const stateMent
            = APP.store.getState()['features/genericiframe'].visible;
        const { editing, partId: participantID }
            = APP.store.getState()['features/etherpad'];

        if (stateMent && participantsD[0]?.id === partId) {
            APP.store.dispatch(sendWhiteBoardInstance(false));
        }
        if (editing && participantID === participantsD[0]?.id) {
            APP.store.dispatch(toogleEtherPad(false));
        }

        this._stopProxyConnection();
        if (config.enableScreenshotCapture) {
            APP.store.dispatch(toggleScreenshotCaptureEffect(false));
        }

        // It can happen that presenter GUM is in progress while screensharing is being turned off. Here it needs to
        // wait for that GUM to be resolved in order to prevent leaking the presenter track(this.localPresenterVideo
        // will be null when SS is being turned off, but it will initialize once GUM resolves).
        let promise = _prevMutePresenterVideo = _prevMutePresenterVideo.then(
            () => {
                // mute the presenter track if it exists.
                if (this.localPresenterVideo) {
                    APP.store.dispatch(
                        setVideoMuted(true, MEDIA_TYPE.PRESENTER)
                    );

                    return this.localPresenterVideo.dispose().then(() => {
                        APP.store.dispatch(
                            trackRemoved(this.localPresenterVideo)
                        );
                        this.localPresenterVideo = null;
                    });
                }
            }
        );

        // If system audio was also shared stop the AudioMixerEffect and dispose of the desktop audio track.
        if (this._mixerEffect) {
            const localAudio = getLocalMHAudioTrack(APP.store.getState());

            if (localAudio) {
                await localAudio.setEffect(undefined);
            }
            await this._desktopAudioStream.dispose();
            this._mixerEffect = undefined;
            this._desktopAudioStream = undefined;

        // In case there was no local audio when screen sharing was started the fact that we set the audio stream to
        // null will take care of the desktop audio stream cleanup.
        } else if (this._desktopAudioStream) {
            await room.replaceTrack(this._desktopAudioStream, null);
            this._desktopAudioStream.dispose();
            this._desktopAudioStream = undefined;
        }

        // Update screen audio share state
        // APP.store.dispatch(setScreenAudioShareState(false));

        // Helper function to check if video devices are available
        const areVideoDevicesAvailable = () => {
            const state = APP.store.getState();
            const devices = state['features/base/devices'];

            // Check if video input devices are available
            return devices
                && devices.availableDevices
                && devices.availableDevices.videoInput
                && devices.availableDevices.videoInput.length > 0;
        };

        // Helper function to check if video is actually available
        const isVideoActuallyAvailable = () => {
            const state = APP.store.getState();
            const tracks = state['features/base/tracks'];
            const localVideoTrack = getLocalVideoTrack(tracks);

            // Check if there's a valid local video track that's not a desktop track
            return localVideoTrack
                && localVideoTrack.mhTrack
                && localVideoTrack.videoType !== 'desktop'
                && !localVideoTrack.muted;
        };

        // Helper function to safely create video tracks with fallback
        const safelyCreateVideoTrack = async () => {
            try {
                if (!isVideoActuallyAvailable()) {
                    logger.debug('No actual video available, attempting to create video track with fallback constraints.');

                    return Promise.resolve(null);
                }
                const [ stream ] = await createLocalTracksF({ devices: [ 'video' ] });

                logger.debug(
                    `_turnScreenSharingOff successfully created video track: ${stream}`
                );

                return stream;
            } catch (error) {
                logger.warn('Failed to create video track, continuing without video:', error);

                return null;
            }
        };

        // Helper function to safely use video stream
        const safelyUseVideoStream = async stream => {
            // if (stream) {
            try {

                await this.useScreenShareVideoStream(stream);

                logger.debug('Successfully switched to video stream');
            } catch (error) {
                logger.warn('Failed to use video stream, continuing without video:', error);
            }

            // }
        };

        // Determine if we should attempt to restore video based on actual video availability and device availability
        const shouldRestoreVideo = didHaveVideo
            && (isVideoActuallyAvailable() || areVideoDevicesAvailable());

        if (shouldRestoreVideo) {
            logger.debug('Attempting to restore video after screen sharing');
            promise = promise
                .then(() => safelyCreateVideoTrack())
                .then(stream => safelyUseVideoStream(stream))
                .catch(error => {
                    logger.error('Error in video track creation/usage, continuing:', error);

                    // Don't reject the promise, just log the error and continue
                });
        } else {
            logger.debug('Skipping video restoration - no video track available and no video devices detected');
            const localVideoTrackDesktop = getLocalVideoTrackDesktop(APP.store.getState());

            if (localVideoTrackDesktop) {
                try {
                    APP.store.dispatch(
                        trackMutedChanged(localVideoTrackDesktop.mhTrack, true)
                    );

                    room.sendCommand('desktopTrackMuted', {
                        attributes: {
                            id: localVideoTrackDesktop.participantId,
                            muted: true,
                            videoType: 'desktop'
                        }
                    });
                } catch (error) {
                    logger.warn('Failed to mute desktop track:', error);
                }
            }

            promise = promise
                .then(() => safelyCreateVideoTrack())
                .then(stream => safelyUseVideoStream(stream))
                .then(() => {
                    try {
                        muteLocalVideo(true);
                        logger.debug('Successfully muted local video');
                    } catch (error) {
                        logger.warn('Failed to mute local video:', error);
                    }
                })
                .catch(error => {
                    logger.error('Error in video handling, continuing:', error);

                    // Don't reject the promise, just log the error and continue
                });
        }

        return promise.then(
            () => {
                this.videoSwitchInProgress = false;
                sendAnalytics(createScreenSharingEvent('stopped'));
                logger.debug('Screen sharing stopped successfully.');
            },
            error => {
                this.videoSwitchInProgress = false;
                logger.error(`_turnScreenSharingOff failed: ${error}`);

                // Even if there was an error, we should still mark screen sharing as stopped
                // to prevent the UI from being stuck in a screensharing state
                sendAnalytics(createScreenSharingEvent('stopped'));
                logger.debug('Screen sharing stopped with errors.');

                // Don't re-throw the error to prevent the UI from being stuck
            }
        );
    },

    /**
     * Toggles between screen sharing and camera video if the toggle parameter
     * is not specified and starts the procedure for obtaining new screen
     * sharing/video track otherwise.
     *
     * @param {boolean} [toggle] - If true - new screen sharing track will be
     * obtained. If false - new video track will be obtain. If not specified -
     * toggles between screen sharing and camera video.
     * @param {Object} [options] - Screen sharing options that will be passed to
     * createLocalTracks.
     * @param {Array<string>} [options.desktopSharingSources] - Array with the
     * sources that have to be displayed in the desktop picker window ('screen',
     * 'window', etc.).
     * @returns {Promise.<T>}
     */
    async toggleScreenSharing(
            toggle = !this._untoggleScreenSharing,
            options = {}
    ) {
        logger.debug(`toggleScreenSharing: ${toggle}`);
        if (this.videoSwitchInProgress) {
            return Promise.reject(i18next.t('dialog.switchInProgress'));
        }
        if (!MeetHourJS.isDesktopSharingEnabled()) {
            return Promise.reject(
                i18next.t('dialog.cannotToggleScreenSharingNotSupported')
            );
        }

        if (this.isAudioOnly()) {
            return Promise.reject(APP.store.dispatch(
                showNotification({
                    descriptionKey: 'notify.startSilentDescription',
                    titleKey: 'dialog.noScreensharingInAudioOnlyMode'
                })
            ));

        }

        if (toggle) {
            try {
                await this._switchToScreenSharing(options);

                return;
            } catch (err) {
                const { partId }
                    = state['features/genericiframe'];
                const participants
                    = state['features/base/participants'];
                const participantsD = participants.filter(
                    i => i.local === true
                );
                const stateMent
                    = state['features/genericiframe'].visible;
                const { editing, partId: participantID }
                    = state['features/etherpad'];

                if (stateMent && participantsD[0]?.id === partId) {
                    APP.store.dispatch(sendWhiteBoardInstance(false));
                }
                if (editing && participantID === participantsD[0]?.id) {
                    APP.store.dispatch(toogleEtherPad(false));
                }
                room.sendCommand('WHITEBOARD_COMMAND', {
                    attributes: { value: 'false',
                        partId: null }
                });
                room.sendCommand('ETHERPAD_COMMIT', {
                    attributes: { value: 'false',
                        partId: null }
                });
                logger.error('Failed to switch to screensharing', err);

                return;
            }
        }

        return this._untoggleScreenSharing
            ? this._untoggleScreenSharing()
            : Promise.resolve();
    },

    /** .........
     * Creates desktop (screensharing) {@link MHLocalTrack}
     *
     * @param {Object} [options] - Screen sharing options that will be passed to
     * createLocalTracks.
     * @param {Object} [options.desktopSharing]
     * @param {Object} [options.desktopStream] - An existing desktop stream to
     * use instead of creating a new desktop stream.
     * @returns {Promise.<MHLocalTrack>} - A Promise resolved with
     * {@link MHLocalTrack} for the screensharing or rejected with
     * {@link MHTrackError}.
     *
     * @private
     */
    _createDesktopTrack(options = {}) {
        const didHaveVideo = !this.isLocalVideoMuted();

        const getDesktopStreamPromise = options.desktopStream
            ? Promise.resolve([ options.desktopStream ])
            : createLocalTracksF({
                desktopSharingSourceDevice: options.desktopSharingSources
                    ? null : config._desktopSharingSourceDevice,
                desktopSharingSources: options.desktopSharingSources,
                devices: [ 'desktop' ]
            });

        return getDesktopStreamPromise.then(desktopStreams => {
            // Stores the "untoggle" handler which remembers whether was
            // there any video before and whether was it muted.
            this._untoggleScreenSharing
                = this._turnScreenSharingOff.bind(this, didHaveVideo);

            const desktopVideoStream = desktopStreams.find(stream => stream.getType() === MEDIA_TYPE.VIDEO);
            const desktopAudioStream = desktopStreams.find(stream => stream.getType() === MEDIA_TYPE.AUDIO);

            if (desktopAudioStream) {
                desktopAudioStream.on(
                    MHTrackEvents.LOCAL_TRACK_STOPPED,
                    () => {
                        logger.debug(`Local screensharing audio track stopped. ${this.isSharingScreen}`);

                        // Handle case where screen share was stopped from  the browsers 'screen share in progress'
                        // window. If audio screen sharing is stopped via the normal UX flow this point shouldn't
                        // be reached.
                        isScreenAudioShared(APP.store.getState())
                            && this._untoggleScreenSharing
                            && this._untoggleScreenSharing();
                    }
                );
            }

            if (desktopVideoStream) {
                desktopVideoStream.on(
                    MHTrackEvents.LOCAL_TRACK_STOPPED,
                    () => {
                        logger.debug(`Local screensharing track stopped. ${this.isSharingScreen}`);

                        // If the stream was stopped during screen sharing
                        // session then we should switch back to video.
                        this.isSharingScreen
                            && this._untoggleScreenSharing
                            && this._untoggleScreenSharing();
                    }
                );
            }

            return desktopStreams;
        }, error => {
            throw error;
        });
    },

    /**
     * Validates screen sharing capabilities and permissions.
     *
     * @returns {boolean} - True if screen sharing is supported and available.
     * @private
     */
    _validateScreenSharingCapabilities() {
        // Check if screen sharing is supported by the browser
        if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
            logger.warn('Screen sharing not supported by browser');

            return false;
        }

        // Check if we're in a secure context (required for screen sharing)
        if (!window.isSecureContext) {
            logger.warn('Screen sharing requires secure context (HTTPS)');

            return false;
        }

        // Check if screen sharing is enabled in config
        if (config.disableScreenSharing) {
            logger.warn('Screen sharing disabled in configuration');

            return false;
        }

        return true;
    },

    /**
     * Checks if screen sharing is currently active.
     *
     * @returns {boolean} - True if screen sharing is currently active.
     */
    isScreenSharingActive() {
        return this.isSharingScreen;
    },

    /**
     * Gets the current screen sharing status and details.
     *
     * @returns {Object} - Object containing screen sharing status and details.
     */
    getScreenSharingStatus() {
        return {
            isActive: this.isSharingScreen,
            hasAudio: Boolean(this._desktopAudioStream),
            hasVideo: Boolean(this.localVideo && this.localVideo.videoType === 'desktop'),
            sourceType: this.localVideo?.sourceType,
            canShare: this._validateScreenSharingCapabilities()
        };
    },

    /**
     * Requests screen sharing permission and starts screen sharing if granted.
     *
     * @param {Object} options - Screen sharing options.
     * @returns {Promise} - Promise that resolves when screen sharing starts or rejects on error.
     */
    async requestScreenSharingPermission(options = {}) {
        if (!this._validateScreenSharingCapabilities()) {
            throw new Error('Screen sharing not supported or not available');
        }

        if (this.isSharingScreen) {
            logger.warn('Screen sharing is already active');

            return Promise.resolve();
        }

        try {
            // Request permission first
            const stream = await navigator.mediaDevices.getDisplayMedia({
                video: true,
                audio: options.includeAudio || false
            });

            // If permission granted, start screen sharing
            return this.toggleScreenSharing(true, {
                ...options,
                desktopStream: stream
            });
        } catch (error) {
            logger.error('Screen sharing permission denied or failed:', error);
            throw error;
        }
    },

    /**
     * Creates a new instance of presenter effect. A new video track is created
     * using the new set of constraints that are calculated based on
     * the height of the desktop that is being currently shared.
     *
     * @param {number} height - The height of the desktop stream that is being
     * currently shared.
     * @param {string} cameraDeviceId - The device id of the camera to be used.
     * @returns {Promise<MHStreamPresenterEffect>} - A promise resolved with
     * {@link MHStreamPresenterEffect} if it succeeds.
     */
    async _createPresenterStreamEffect(height = null, cameraDeviceId = null) {
        if (!this.localPresenterVideo) {
            const camera
                = cameraDeviceId
                ?? getUserSelectedCameraDeviceId(APP.store.getState());

            try {
                this.localPresenterVideo = await createLocalPresenterTrack(
                    { cameraDeviceId: camera },
                    height
                );
            } catch (err) {
                logger.error(
                    'Failed to create a camera track for presenter',
                    err
                );

                return;
            }
            APP.store.dispatch(trackAdded(this.localPresenterVideo));
        }
        try {
            const effect = await createPresenterEffect(
                this.localPresenterVideo.stream
            );

            return effect;
        } catch (err) {
            logger.error('Failed to create the presenter effect', err);
        }
    },

    /**
     * Tries to turn the presenter video track on or off. If a presenter track
     * doesn't exist, a new video track is created.
     *
     * @param mute - True for mute and false for unmute.
     *
     * @private
     */
    async _mutePresenterVideo(mute) {
        const maybeShowErrorDialog = error => {
            APP.store.dispatch(notifyCameraError(error));
        };

        // Check for NO-OP
        if (
            mute
            && (!this.localPresenterVideo || this.localPresenterVideo.isMuted())
        ) {
            return;
        } else if (
            !mute
            && this.localPresenterVideo
            && !this.localPresenterVideo.isMuted()
        ) {
            return;
        }

        // Create a new presenter track and apply the presenter effect.
        if (!this.localPresenterVideo && !mute) {
            const { height, width }
                = this.localVideo.track.getSettings()
                ?? this.localVideo.track.getConstraints();
            const isPortrait = height >= width;
            const DESKTOP_STREAM_CAP = 720;

            // Config.js setting for resizing high resolution desktop tracks to 720p when presenter is turned on.
            const resizeEnabled
                = config.videoQuality
                && config.videoQuality.resizeDesktopForPresenter;
            const highResolutionTrack
                = (isPortrait && width > DESKTOP_STREAM_CAP)
                || (!isPortrait && height > DESKTOP_STREAM_CAP);

            // Resizing the desktop track for presenter is causing blurriness of the desktop share on chrome.
            // Disable resizing by default, enable it only when config.js setting is enabled.
            // Firefox doesn't return width and height for desktop tracks. Therefore, track needs to be resized
            // for creating the canvas for presenter.
            const resizeDesktopStream
                = browser.isFirefox() || (highResolutionTrack && resizeEnabled);

            if (resizeDesktopStream) {
                let desktopResizeConstraints = {};

                if (height && width) {
                    const advancedConstraints = [
                        { aspectRatio: (width / height).toPrecision(4) }
                    ];
                    const constraint = isPortrait
                        ? { width: DESKTOP_STREAM_CAP }
                        : { height: DESKTOP_STREAM_CAP };

                    advancedConstraints.push(constraint);
                    desktopResizeConstraints.advanced = advancedConstraints;
                } else {
                    desktopResizeConstraints = {
                        width: 1280,
                        height: 720
                    };
                }

                // Apply the contraints on the desktop track.
                try {
                    await this.localVideo.track.applyConstraints(
                        desktopResizeConstraints
                    );
                } catch (err) {
                    logger.error(
                        'Failed to apply constraints on the desktop stream for presenter mode',
                        err
                    );

                    return;
                }
            }
            const trackHeight = resizeDesktopStream
                ? this.localVideo.track.getSettings().height
                  ?? DESKTOP_STREAM_CAP
                : height;
            let effect;

            try {
                effect = await this._createPresenterStreamEffect(trackHeight);
            } catch (err) {
                logger.error('Failed to unmute Presenter Video', err);
                maybeShowErrorDialog(err);

                return;
            }

            // Replace the desktop track on the peerconnection.
            try {
                await this.localVideo.setEffect(effect);
                APP.store.dispatch(setVideoMuted(mute, MEDIA_TYPE.PRESENTER));
                this.setVideoMuteStatus(mute);
            } catch (err) {
                logger.error('Failed to apply the Presenter effect', err);
            }
        } else {
            APP.store.dispatch(setVideoMuted(mute, MEDIA_TYPE.PRESENTER));
        }
    },

    /**
     * Tries to switch to the screensharing mode by disposing camera stream and
     * replacing it with a desktop one.
     *
     * @param {Object} [options] - Screen sharing options that will be passed to
     * createLocalTracks.
     *
     * @returns {Promise} - A Promise resolved if the operation succeeds or
     * rejected with some unknown type of error in case it fails. Promise will
     * be rejected immediately if {@link videoSwitchInProgress} is true.
     *
     * @private
     */
    _switchToScreenSharing(options = {}) {
        if (this.videoSwitchInProgress) {
            return Promise.reject(i18next.t('dialog.switchInProgress'));
        }

        this.videoSwitchInProgress = true;

        return this._createDesktopTrack(options)
            .then(async streams => {
                const desktopVideoStream = streams.find(
                    stream => stream.getType() === MEDIA_TYPE.VIDEO
                );

                if (desktopVideoStream) {
                    logger.debug(
                        `_switchToScreenSharing is using ${desktopVideoStream} for useVideoStream`
                    );
                    await this.useScreenShareVideoStream(desktopVideoStream);
                }

                this._desktopAudioStream = streams.find(
                    stream => stream.getType() === MEDIA_TYPE.AUDIO
                );

                if (this._desktopAudioStream) {
                    // If there is a localAudio stream, mix in the desktop audio stream captured by the screen sharing
                    // api.
                    if (this.localAudio) {
                        this._mixerEffect = new AudioMixerEffect(
                            this._desktopAudioStream
                        );

                        await this.localAudio.setEffect(this._mixerEffect);
                    } else {
                        // If no local stream is present ( i.e. no input audio devices) we use the screen share audio
                        // stream as we would use a regular stream.
                        // eslint-disable-next-line no-lonely-if
                        if (this._desktopAudioStream) {
                            await this.useAudioStream(this._desktopAudioStream);
                        }
                    }

                    // Update screen audio share state
                    // APP.store.dispatch(setScreenAudioShareState(true));
                }
            })
            .then(() => {
                this.videoSwitchInProgress = false;
                if (config.enableScreenshotCapture) {
                    APP.store.dispatch(toggleScreenshotCaptureEffect(true));
                }
                sendAnalytics(createScreenSharingEvent('started'));
                logger.log('Screen sharing started');
            })
            .catch(error => {
                this.videoSwitchInProgress = false;

                // Pawel: With this call I'm trying to preserve the original
                // behaviour although it is not clear why would we "untoggle"
                // on failure. I suppose it was to restore video in case there
                // was some problem during "this.useVideoStream(desktopStream)".
                // It's important to note that the handler will not be available
                // if we fail early on trying to get desktop media (which makes
                // sense, because the camera video is still being used, so
                // nothing to "untoggle").
                if (this._untoggleScreenSharing) {
                    this._untoggleScreenSharing();
                }

                // FIXME the code inside of _handleScreenSharingError is
                // asynchronous, but does not return a Promise and is not part
                // of the current Promise chain.
                this._handleScreenSharingError(error);

                return Promise.reject(error);
            });
    },

    /**
     * Handles {@link MHTrackError} returned by the lib-meet-hour when
     * trying to create screensharing track. It will either do nothing if
     * the dialog was canceled on user's request or display an error if
     * screensharing couldn't be started.
     *
     * @param {MHTrackError} error - The error returned by
     * {@link _createDesktopTrack} Promise.
     * @private
     */
    _handleScreenSharingError(error) {
        if (error.name === MHTrackErrors.SCREENSHARING_USER_CANCELED) {
            return;
        }

        logger.error('failed to share local desktop', error);

        // Reset screen sharing state
        this.isSharingScreen = false;
        this._untoggleScreenSharing = null;
        this.videoSwitchInProgress = false;

        // Clean up any existing desktop audio stream
        if (this._desktopAudioStream) {
            this._desktopAudioStream.dispose();
            this._desktopAudioStream = undefined;
        }

        // Clean up mixer effect
        if (this._mixerEffect) {
            this._mixerEffect = undefined;
        }

        // Handling:
        // MHTrackErrors.CONSTRAINT_FAILED
        // MHTrackErrors.PERMISSION_DENIED
        // MHTrackErrors.SCREENSHARING_GENERIC_ERROR
        // and any other
        let descriptionKey;
        let titleKey;

        if (error.name === MHTrackErrors.PERMISSION_DENIED) {
            descriptionKey = 'dialog.screenSharingPermissionDeniedError';
            titleKey = 'dialog.screenSharingFailedTitle';
        } else if (error.name === MHTrackErrors.CONSTRAINT_FAILED) {
            descriptionKey = 'dialog.cameraConstraintFailedError';
            titleKey = 'deviceError.cameraError';
        } else if (error.name === MHTrackErrors.SCREENSHARING_GENERIC_ERROR) {
            descriptionKey = 'dialog.screenSharingFailed';
            titleKey = 'dialog.screenSharingFailedTitle';
        } else if (error === AUDIO_ONLY_SCREEN_SHARE_NO_TRACK) {
            descriptionKey = 'notify.screenShareNoAudio';
            titleKey = 'notify.screenShareNoAudioTitle';
        }

        APP.store.dispatch(showErrorNotification({
            descriptionKey,
            titleKey
        }, NOTIFICATION_TIMEOUT_TYPE.LONG));
    },

    /**
     * Setup interaction between conference and UI.
     */
    _setupListeners() {
        // add local streams when joined to the conference
        room.on(MHConferenceEvents.CONFERENCE_JOINED, () => {
            this._onConferenceJoined();
        });

        room.on(
            MHConferenceEvents.CONFERENCE_JOIN_IN_PROGRESS,
            () => APP.store.dispatch(conferenceJoinInProgress(room)));

        room.on(
            MHConferenceEvents.CONFERENCE_LEFT,
            (...args) => {
                APP.store.dispatch(conferenceTimestampChanged(0));
                APP.store.dispatch(conferenceLeft(room, ...args));
            });

        room.on(MHConferenceEvents.CONFERENCE_UNIQUE_ID_SET, (...args) =>
            APP.store.dispatch(conferenceUniqueIdSet(room, ...args))
        );

        room.on(
            MHConferenceEvents.AUTH_STATUS_CHANGED,
            (authEnabled, authLogin) =>
                APP.store.dispatch(authStatusChanged(authEnabled, authLogin))
        );

        room.on(MHConferenceEvents.PARTCIPANT_FEATURES_CHANGED, user => {
            APP.store.dispatch(updateRemoteParticipantFeatures(user));
        });
        room.on(MHConferenceEvents.USER_JOINED, (id, user) => {
            // The logic shared between RN and web.
            commonUserJoinedHandling(APP.store, room, user);

            if (user.isHidden()) {
                return;
            }

            APP.store.dispatch(updateRemoteParticipantFeatures(user));
            logger.log(`USER ${id} connnected:`, user);
            APP.UI.addUser(user);
        });

        room.on(MHConferenceEvents.USER_LEFT, (id, user) => {
            // The logic shared between RN and web.
            commonUserLeftHandling(APP.store, room, user);

            if (user.isHidden()) {
                return;
            }

            logger.log(`USER ${id} LEFT:`, user);

            APP.UI.onSharedVideoStop(id);
        });

        room.on(MHConferenceEvents.USER_STATUS_CHANGED, (id, status) => {
            APP.store.dispatch(participantPresenceChanged(id, status));

            const user = room.getParticipantById(id);

            if (user) {
                APP.UI.updateUserStatus(user, status);
            }
        });

        room.on(MHConferenceEvents.USER_ROLE_CHANGED, (id, role) => {
            if (this.isLocalId(id)) {
                //  logger.info(`My role changed, new role: ${role}`);

                APP.store.dispatch(localParticipantRoleChanged(role));
                APP.API.notifyUserRoleChanged(id, role);
            } else {
                APP.store.dispatch(participantRoleChanged(id, role));
            }
        });

        room.on(MHConferenceEvents.TRACK_ADDED, track => {
            if (!track) {
                return;
            }

            APP.store.dispatch(trackAdded(track));
        });

        room.on(MHConferenceEvents.TRACK_REMOVED, track => {

            if (!track) {
                return;
            }

            APP.store.dispatch(trackRemoved(track));
        });

        room.on(MHConferenceEvents.TRACK_AUDIO_LEVEL_CHANGED, (id, lvl) => {
            let newLvl = lvl;

            if (
                this.isLocalId(id)
                && this.localAudio
                && this.localAudio.isMuted()
            ) {
                newLvl = 0;
            }

            if (config.debug) {
                this.audioLevelsMap[id] = newLvl;
                if (config.debugAudioLevels) {
                    logger.log(`AudioLevel:${id}/${newLvl}`);
                }
            }

            APP.UI.setAudioLevel(id, newLvl);
        });

        room.on(
            MHConferenceEvents.TRACK_MUTE_CHANGED,
            (track, participantThatMutedUs) => {
                if (participantThatMutedUs) {
                    APP.store.dispatch(
                        participantMutedUs(
                            participantThatMutedUs,
                            track,
                            APP.store.getState()
                        )
                    );
                    logger.log('TRACK_MUTE_CHANGED while screen sharing');
                    if (this.isSharingScreen && track.isVideoTrack()) {
                        logger.log('TRACK_MUTE_CHANGED while screen sharing');
                        this._turnScreenSharingOff(false);
                    }
                }
            }
        );

        room.on(MHConferenceEvents.SUBJECT_CHANGED, subject =>
            APP.store.dispatch(conferenceSubjectChanged(subject))
        );

        room.addCommandListener(
            this.commands.defaults.CONFERENCE_SUBJECT,
            ({ value }) => {
                APP.store.dispatch(conferenceSubjectChanged(value));
            }
        );

        room.on(
            MHConferenceEvents.LAST_N_ENDPOINTS_CHANGED,
            (leavingIds, enteringIds) =>
                APP.UI.handleLastNEndpoints(leavingIds, enteringIds)
        );

        room.on(MHConferenceEvents.P2P_STATUS, (mhConference, p2p) =>
            APP.store.dispatch(p2pStatusChanged(p2p))
        );

        room.on(
            MHConferenceEvents.PARTICIPANT_CONN_STATUS_CHANGED,
            (id, connectionStatus) =>
                APP.store.dispatch(
                    participantConnectionStatusChanged(id, connectionStatus)
                )
        );

        room.on(MHConferenceEvents.DOMINANT_SPEAKER_CHANGED, id =>
            APP.store.dispatch(dominantSpeakerChanged(id, room))
        );

        room.on(
            MHConferenceEvents.CONFERENCE_CREATED_TIMESTAMP,
            conferenceTimestamp => {
                APP.store.dispatch(
                    conferenceTimestampChanged(conferenceTimestamp)
                );
                APP.API.notifyConferenceCreatedTimestamp(conferenceTimestamp);
            }

        );

        room.on(MHConferenceEvents.CONNECTION_INTERRUPTED, () => {
            APP.store.dispatch(
                localParticipantConnectionStatusChanged(
                    MHParticipantConnectionStatus.INTERRUPTED
                )
            );
        });

        room.on(MHConferenceEvents.CONNECTION_RESTORED, () => {
            APP.store.dispatch(
                localParticipantConnectionStatusChanged(
                    MHParticipantConnectionStatus.ACTIVE
                )
            );
        });

        room.on(MHConferenceEvents.DISPLAY_NAME_CHANGED, (id, displayName) => {
            const formattedDisplayName = getNormalizedDisplayName(displayName);

            APP.store.dispatch(
                participantUpdated({
                    conference: room,
                    id,
                    name: formattedDisplayName
                })
            );
            APP.API.notifyDisplayNameChanged(id, {
                displayName: formattedDisplayName,
                formattedDisplayName: appendSuffix(
                    formattedDisplayName
                        || interfaceConfig.DEFAULT_REMOTE_DISPLAY_NAME
                )
            });
        });
        room.on(MHConferenceEvents.BOT_TYPE_CHANGED, (id, botType) => {
            APP.store.dispatch(
                participantUpdated({
                    conference: room,
                    id,
                    botType
                })
            );
        });

        // isTranscribingStatus adding extra condition that when transcription is on,letting transcriber not to leave the call,when stopping the recorder
        room.on(
            MHConferenceEvents.TRANSCRIPTION_STATUS_CHANGED,
            (status, id, abruptly) => {
                const isTranscribingStatus = APP.store.getState()['features/transcribing'].isTranscribing;

                if (status === MeetHourJS.constants.transcriptionStatus.ON) {
                    APP.store.dispatch(transcriberJoined(id));
                } else if (status === MeetHourJS.constants.transcriptionStatus.OFF && isTranscribingStatus === false) {
                    APP.store.dispatch(transcriberLeft(id, abruptly));
                }
            });

        room.on(MHConferenceEvents.ENDPOINT_MESSAGE_RECEIVED, (...args) => {
            APP.store.dispatch(endpointMessageReceived(...args));
            if (args && args.length >= 2) {
                const [ sender, eventData ] = args;

                if (eventData.name === ENDPOINT_TEXT_MESSAGE_NAME) {
                    APP.API.notifyEndpointTextMessageReceived({
                        senderInfo: {
                            jid: sender._jid,
                            id: sender._id
                        },
                        eventData
                    });
                }
            }
        });

        room.on(
            MHConferenceEvents.NON_PARTICIPANT_MESSAGE_RECEIVED,
            (...args) => {
                APP.store.dispatch(nonParticipantMessageReceived(...args));
                APP.API.notifyNonParticipantMessageReceived(...args);
            });

        room.on(
            MHConferenceEvents.LOCK_STATE_CHANGED,
            (...args) => APP.store.dispatch(lockStateChanged(room, ...args)));

        room.on(MHConferenceEvents.KICKED, (participant, reason) => {
            APP.store.dispatch(kickedOut(room, participant, reason));
        });

        room.on(MHConferenceEvents.PARTICIPANT_KICKED, (kicker, kicked) => {
            APP.store.dispatch(participantKicked(kicker, kicked));
        });

        room.on(MHConferenceEvents.SUSPEND_DETECTED, () => {
            APP.store.dispatch(suspendDetected());
        });

        APP.UI.addListener(UIEvents.AUDIO_MUTED, muted => {
            this.muteAudio(muted);
        });
        APP.UI.addListener(UIEvents.VIDEO_MUTED, muted => {
            this.muteVideo(muted);
        });

        room.addCommandListener(
            this.commands.defaults.ETHERPAD,
            ({ value }) => {
                APP.UI.initEtherpad(value);

                // TODO: Remove as soon as the one below works
                APP.UI.initGenericIFrame();
            }
        );

        room.addCommandListener(
            'desktopTrackMuted',
            value => {
                const { id, muted, videoType } = value.attributes;
                const desktopTrack = APP.store.getState()['features/base/tracks'].find(track => track.participantId === id && track.videoType === videoType);

                if (desktopTrack && !desktopTrack.local) {
                    APP.store.dispatch(trackMutedChanged(desktopTrack.mhTrack, muted === 'true'));

                    if (muted === 'true') {
                        APP.store.dispatch(toggleTileView(true));
                    } else {
                        APP.store.dispatch(selectParticipantInLargeVideo(id));

                        if (APP.store.getState()['features/video-layout'].tileViewEnabled) {
                            APP.store.dispatch(toggleTileView(false));
                        }
                    }
                }
            }
        );

        room.addCommandListener(this.commands.defaults.WHITEBOARD, () => {
            APP.UI.initGenericIFrame();
        });

        APP.UI.addListener(
            UIEvents.EMAIL_CHANGED,
            this.changeLocalEmail.bind(this)
        );
        room.addCommandListener(this.commands.defaults.EMAIL, (data, from) => {
            APP.store.dispatch(
                participantUpdated({
                    conference: room,
                    id: from,
                    email: data.value
                })
            );
        });

        room.addCommandListener(
            this.commands.defaults.AVATAR_URL,
            (data, from) => {
                APP.store.dispatch(
                    participantUpdated({
                        conference: room,
                        id: from,
                        avatarURL: data.value
                    })
                );
            }
        );

        APP.UI.addListener(
            UIEvents.NICKNAME_CHANGED,
            this.changeLocalDisplayName.bind(this)
        );

        room.on(
            MHConferenceEvents.START_MUTED_POLICY_CHANGED,
            ({ audio, video }) => {
                APP.store.dispatch(onStartMutedPolicyChanged(audio, video));
            }
        );
        room.on(MHConferenceEvents.STARTED_MUTED, () => {
            const audioMuted = room.isStartAudioMuted();
            const videoMuted = room.isStartVideoMuted();
            const localTracks = getLocalTracks(
                APP.store.getState()['features/base/tracks']
            );
            const promises = [];

            APP.store.dispatch(setAudioMuted(audioMuted));
            APP.store.dispatch(setVideoMuted(videoMuted));

            // Remove the tracks from the peerconnection.
            for (const track of localTracks) {
                if (audioMuted && track?.mhTrack?.getType() === MEDIA_TYPE.AUDIO) {
                    promises.push(this.useAudioStream(null));
                }
                if (videoMuted && track?.mhTrack?.getType() === MEDIA_TYPE.VIDEO) {
                    promises.push(this.useVideoStream(null));
                }
            }

            Promise.allSettled(promises).then(() =>
                APP.UI.notifyInitiallyMuted()
            );
        });

        room.on(MHConferenceEvents.DATA_CHANNEL_OPENED, () => {
            APP.store.dispatch(dataChannelOpened());
        });

        // call hangup
        APP.UI.addListener(UIEvents.HANGUP, () => {
            this.hangup(true);
        });

        // logout
        APP.UI.addListener(UIEvents.LOGOUT, () => {
            AuthHandler.logout(room).then(url => {
                if (url) {
                    UIUtil.redirect(url);
                } else {
                    this.hangup(true);
                }
            });
        });

        APP.UI.addListener(UIEvents.AUTH_CLICKED, () => {
            AuthHandler.authenticate(room);
        });

        APP.UI.addListener(UIEvents.VIDEO_DEVICE_CHANGED, cameraDeviceId => {
            const videoWasMuted = this.isLocalVideoMuted();

            sendAnalytics(createDeviceChangedEvent('video', 'input'));

            // If both screenshare and video are in progress, restart the
            // presenter mode with the new camera device.
            if (this.isSharingScreen && !videoWasMuted) {
                const { height } = this.localVideo.track.getSettings();

                // dispose the existing presenter track and create a new
                // camera track.
                // FIXME MHLocalTrack.dispose is async and should be waited for
                this.localPresenterVideo && this.localPresenterVideo.dispose();
                this.localPresenterVideo = null;

                return this._createPresenterStreamEffect(height, cameraDeviceId)
                    .then(effect => this.localVideo.setEffect(effect))
                    .then(() => {
                        this.setVideoMuteStatus(false);
                        logger.log(
                            'Switched local video device while screen sharing and the video is unmuted'
                        );
                        this._updateVideoDeviceId();
                    })
                    .catch(err => APP.store.dispatch(notifyCameraError(err)));

                // If screenshare is in progress but video is muted, update the default device
                // id for video, dispose the existing presenter track and create a new effect
                // that can be applied on un-mute.
            } else if (this.isSharingScreen && videoWasMuted) {
                logger.log(
                    'Switched local video device: while screen sharing and the video is muted'
                );
                const { height } = this.localVideo.track.getSettings();

                this._updateVideoDeviceId();

                // FIXME MHLocalTrack.dispose is async and should be waited for
                this.localPresenterVideo && this.localPresenterVideo.dispose();
                this.localPresenterVideo = null;
                this._createPresenterStreamEffect(height, cameraDeviceId);

                // if there is only video, switch to the new camera stream.
            } else {
                createLocalTracksF({
                    devices: [ 'video' ],
                    cameraDeviceId,
                    micDeviceId: null
                })
                    .then(([ stream ]) => {
                        // if we are in audio only mode or video was muted before
                        // changing device, then mute
                        if (this.isAudioOnly() || videoWasMuted) {
                            return stream.mute().then(() => stream);
                        }

                        return stream;
                    })
                    .then(stream => {
                        logger.log('Switching the local video device.');
                        if (stream) {
                            return this.useVideoStream(stream);
                        }
                    })
                    .then(() => {
                        logger.log('Switched local video device.');
                        this._updateVideoDeviceId();
                    })
                    .catch(error => {
                        logger.error(
                            `Switching the local video device failed: ${error}`
                        );

                        return APP.store.dispatch(notifyCameraError(error));
                    });
            }
        });

        // APP.UI.addListener(UIEvents.AUDIO_DEVICE_CHANGED, micDeviceId => {
        //     const audioWasMuted = this.isLocalAudioMuted();

        //     // When the 'default' mic needs to be selected, we need to
        //     // pass the real device id to gUM instead of 'default' in order
        //     // to get the correct MediaStreamTrack from chrome because of the
        //     // following bug.
        //     // https://bugs.chromium.org/p/chromium/issues/detail?id=997689
        //     const hasDefaultMicChanged = micDeviceId === 'default';

        //     sendAnalytics(createDeviceChangedEvent('audio', 'input'));
        //     createLocalTracksF({
        //         devices: [ 'audio' ],
        //         cameraDeviceId: null,
        //         micDeviceId: hasDefaultMicChanged
        //             ? getDefaultDeviceId(APP.store.getState(), 'audioInput')
        //             : micDeviceId
        //     })
        //         .then(([ stream ]) => {
        //             // if audio was muted before changing the device, mute
        //             // with the new device
        //             if (audioWasMuted) {
        //                 return stream.mute().then(() => stream);
        //             }

        //             return stream;
        //         })
        //         .then(async stream => {
        //             // In case screen sharing audio is also shared we mix it with new input stream. The old _mixerEffect
        //             // will be cleaned up when the existing track is replaced.
        //             if (this._mixerEffect) {
        //                 this._mixerEffect = new AudioMixerEffect(
        //                     this._desktopAudioStream
        //                 );

        //                 await stream.setEffect(this._mixerEffect);
        //             }
        //             if (stream) {
        //                 return this.useAudioStream(stream);
        //             }
        //         })
        //         .then(() => {
        //             if (this.localAudio && hasDefaultMicChanged) {
        //                 // workaround for the default device to be shown as selected in the
        //                 // settings even when the real device id was passed to gUM because of the
        //                 // above mentioned chrome bug.
        //                 this.localAudio._realDeviceId
        //                     = this.localAudio.deviceId = 'default';
        //             }
        //             logger.log(
        //                 `switched local audio device: ${this.localAudio?.getDeviceId()}`
        //             );

        //             this._updateAudioDeviceId();
        //         })
        //         .catch(err => {
        //             APP.store.dispatch(notifyMicError(err));
        //         });
        // });

        APP.UI.addListener(UIEvents.TOGGLE_AUDIO_ONLY, audioOnly => {
            // FIXME On web video track is stored both in redux and in
            // 'localVideo' field, video is attempted to be unmuted twice when
            // turning off the audio only mode. This will crash the app with
            // 'unmute operation is already in progress'.
            // Because there's no logic in redux about creating new track in
            // case unmute when not track exists the things have to go through
            // muteVideo logic in such case.
            const tracks = APP.store.getState()['features/base/tracks'];
            const isTrackInRedux
                = Boolean(
                    tracks.find(
                        track => track.mhTrack
                            && track?.mhTrack?.getType() === 'video'));

            if (!isTrackInRedux) {
                this.muteVideo(audioOnly);
            }

            // Immediately update the UI by having remote videos and the large
            // video update themselves instead of waiting for some other event
            // to cause the update, usually PARTICIPANT_CONN_STATUS_CHANGED.
            // There is no guarantee another event will trigger the update
            // immediately and in all situations, for example because a remote
            // participant is having connection trouble so no status changes.
            APP.UI.updateAllVideos();
        });

        APP.UI.addListener(
            UIEvents.TOGGLE_SCREENSHARING,
            this.toggleScreenSharing.bind(this)
        );
    },

    /**
     * Cleanups local conference on suspend.
     */
    onSuspendDetected() {
        // After wake up, we will be in a state where conference is left
        // there will be dialog shown to user.
        // We do not want video/audio as we show an overlay and after it
        // user need to rejoin or close, while waking up we can detect
        // camera wakeup as a problem with device.
        // We also do not care about device change, which happens
        // on resume after suspending PC.
        if (this.deviceChangeListener) {
            MeetHourJS.mediaDevices.removeEventListener(
                MHMediaDevicesEvents.DEVICE_LIST_CHANGED,
                this.deviceChangeListener
            );
        }

        this.localVideo = null;
        this.localAudio = null;
    },

    /**
     * Callback invoked when the conference has been successfully joined.
     * Initializes the UI and various other features.
     *
     * @private
     * @returns {void}
     */
    _onConferenceJoined() {
        APP.UI.initConference();

        if (!config.disableShortcuts) {
            APP.keyboardshortcut.init();
        }

        // Initialize noise suppression if enabled in settings
        const state = APP.store.getState();

        if (getNoiseSuppressionEnabledOnStartup(state)) {
            APP.store.dispatch(setNoiseSuppressionEnabled(true));
        }

        APP.store.dispatch(conferenceJoined(room));
    },

    /**
     * Updates the list of current devices.
     *
     * @param {boolean} setDeviceListChangeHandler - Whether to add the deviceList change handlers.
     * @private
     * @returns {Promise}
     */
    _initDeviceList(setDeviceListChangeHandler = false) {
        const { mediaDevices } = MeetHourJS;

        if (
            mediaDevices.isDeviceListAvailable()
            && mediaDevices.isDeviceChangeAvailable()
        ) {
            if (setDeviceListChangeHandler) {
                this.deviceChangeListener = devices =>
                    window.setTimeout(
                        () => this._onDeviceListChanged(devices),
                        0
                    );
                mediaDevices.addEventListener(
                    MHMediaDevicesEvents.DEVICE_LIST_CHANGED,
                    this.deviceChangeListener
                );
            }

            const { dispatch } = APP.store;

            return dispatch(getAvailableDevices()).then(devices => {
                // Ugly way to synchronize real device IDs with local
                // storage and settings menu. This is a workaround until
                // getConstraints() method will be implemented in browsers.
                this._updateAudioDeviceId();

                this._updateVideoDeviceId();

                APP.UI.onAvailableDevicesChanged(devices);
            });
        }

        return Promise.resolve();
    },

    /**
     * Updates the settings for the currently used video device, extracting
     * the device id from the used track.
     *
     * @private
     */
    _updateVideoDeviceId() {
        if (this.localVideo && this.localVideo.videoType === 'camera') {
            APP.store.dispatch(
                updateSettings({
                    cameraDeviceId: this.localVideo.getDeviceId()
                })
            );
        }

        // If screenshare is in progress, get the device id from the presenter track.
        if (this.localPresenterVideo) {
            APP.store.dispatch(
                updateSettings({
                    cameraDeviceId: this.localPresenterVideo.getDeviceId()
                })
            );
        }
    },

    /**
     * Updates the settings for the currently used audio device, extracting
     * the device id from the used track.
     *
     * @private
     */
    _updateAudioDeviceId() {
        if (this.localAudio) {
            APP.store.dispatch(
                updateSettings({
                    micDeviceId: this.localAudio.getDeviceId()
                })
            );
        }
    },

    /**
     * Handles audio device changes.
     *
     * @param {string} micDeviceId - The new device id.
     * @returns {Promise}
     */
    async onAudioDeviceChanged(micDeviceId) {
        const audioWasMuted = this.isLocalAudioMuted();

        // Disable noise suppression if it was enabled on the previous track.
        if (isNoiseSuppressionEnabled(APP.store.getState())) {
            await APP.store.dispatch(setNoiseSuppressionEnabledSetting({
                target: {
                    checked: false
                }
            }));
        }

        // When the 'default' mic needs to be selected, we need to pass the real device id to gUM instead of
        // 'default' in order to get the correct MediaStreamTrack from chrome because of the following bug.
        // https://bugs.chromium.org/p/chromium/issues/detail?id=997689.
        const isDefaultMicSelected = micDeviceId === 'default';
        const selectedDeviceId = isDefaultMicSelected
            ? getDefaultDeviceId(APP.store.getState(), 'audioInput')
            : micDeviceId;

        logger.info(`Switching audio input device to ${selectedDeviceId}`);
        sendAnalytics(createDeviceChangedEvent('audio', 'input'));
        createLocalTracksF({
            devices: [ 'audio' ],
            micDeviceId: selectedDeviceId
        })
        .then(([ stream ]) => {
            // if audio was muted before changing the device, mute
            // with the new device
            if (audioWasMuted) {
                return stream.mute()
                    .then(() => stream);
            }

            return stream;
        })
        .then(async stream => {
            await this._maybeApplyAudioMixerEffect(stream);

            return this.useAudioStream(stream);
        })
        .then(() => {
            const localAudio = getLocalMHAudioTrack(APP.store.getState());

            if (localAudio && isDefaultMicSelected) {
                // workaround for the default device to be shown as selected in the
                // settings even when the real device id was passed to gUM because of the
                // above mentioned chrome bug.
                localAudio._realDeviceId = localAudio.deviceId = 'default';
            }
        })
        .catch(err => {
            logger.error(`Failed to switch to selected audio input device ${selectedDeviceId}, error=${err}`);
            APP.store.dispatch(notifyMicError(err));
        });
    },

    /**
     * Handles video device changes.
     *
     * @param {string} cameraDeviceId - The new device id.
     * @returns {void}
     */
    onVideoDeviceChanged(cameraDeviceId) {
        const videoWasMuted = this.isLocalVideoMuted();
        const localVideoTrack = getLocalMHVideoTrack(APP.store.getState());

        if (localVideoTrack?.getDeviceId() === cameraDeviceId) {
            return;
        }

        sendAnalytics(createDeviceChangedEvent('video', 'input'));

        createLocalTracksF({
            devices: [ 'video' ],
            cameraDeviceId
        })
        .then(([ stream ]) => {
            // if we are in audio only mode or video was muted before
            // changing device, then mute
            if (this.isAudioOnly() || videoWasMuted) {
                return stream.mute()
                    .then(() => stream);
            }

            return stream;
        })
        .then(stream =>

        //  logger.info(`Switching the local video device to ${cameraDeviceId}.`);

            this.useVideoStream(stream)
        )
        .catch(error => {
            logger.error(`Failed to switch to selected camera:${cameraDeviceId}, error:${error}`);

            return APP.store.dispatch(notifyCameraError(error));
        });
    },

    /**
     * Handles audio only changes.
     */
    onToggleAudioOnly() {
        // Immediately update the UI by having remote videos and the large video update themselves.
        const displayedUserId = APP.UI.getLargeVideoID();

        if (displayedUserId) {
            APP.UI.updateLargeVideo(displayedUserId, true);
        }
    },

    /**
     * Event listener for MHMediaDevicesEvents.DEVICE_LIST_CHANGED to
     * handle change of available media devices.
     *
     * @private
     * @param {MediaDeviceInfo[]} devices
     * @returns {Promise}
     */
    _onDeviceListChanged(devices) {
        const oldDevices
            = APP.store.getState()['features/base/devices'].availableDevices;

        APP.store.dispatch(updateDeviceList(devices));

        const newDevices
            = mediaDeviceHelper.getNewMediaDevicesAfterDeviceListChanged(
                devices,
                this.isSharingScreen,
                this.localVideo,
                this.localAudio
            );
        const promises = [];
        const audioWasMuted = this.isLocalAudioMuted();
        const videoWasMuted = this.isLocalVideoMuted();
        const requestedInput = {
            audio: Boolean(newDevices.audioinput),
            video: Boolean(newDevices.videoinput)
        };

        if (typeof newDevices.audiooutput !== 'undefined') {
            const { dispatch } = APP.store;
            const setAudioOutputPromise = setAudioOutputDeviceId(
                newDevices.audiooutput,
                dispatch
            ).catch(); // Just ignore any errors in catch block.

            promises.push(setAudioOutputPromise);
        }

        // Handles the use case when the default device is changed (we are always stopping the streams because it's
        // simpler):
        // If the default device is changed we need to first stop the local streams and then call GUM. Otherwise GUM
        // will return a stream using the old default device.
        if (requestedInput.audio && this.localAudio) {
            this.localAudio.stopStream();
        }

        if (requestedInput.video && this.localVideo) {
            this.localVideo.stopStream();
        }

        // Let's handle unknown/non-preferred devices
        const newAvailDevices
            = APP.store.getState()['features/base/devices'].availableDevices;
        let newAudioDevices = [];
        let oldAudioDevices = [];

        if (typeof newDevices.audiooutput === 'undefined') {
            newAudioDevices = newAvailDevices.audioOutput;
            oldAudioDevices = oldDevices.audioOutput;
        }

        if (!requestedInput.audio) {
            newAudioDevices = newAudioDevices.concat(
                newAvailDevices.audioInput
            );
            oldAudioDevices = oldAudioDevices.concat(oldDevices.audioInput);
        }

        // check for audio
        if (newAudioDevices.length > 0) {
            APP.store.dispatch(
                checkAndNotifyForNewDevice(newAudioDevices, oldAudioDevices)
            );
        }

        // check for video
        if (!requestedInput.video) {
            APP.store.dispatch(
                checkAndNotifyForNewDevice(
                    newAvailDevices.videoInput,
                    oldDevices.videoInput
                )
            );
        }

        // When the 'default' mic needs to be selected, we need to
        // pass the real device id to gUM instead of 'default' in order
        // to get the correct MediaStreamTrack from chrome because of the
        // following bug.
        // https://bugs.chromium.org/p/chromium/issues/detail?id=997689
        const hasDefaultMicChanged = newDevices.audioinput === 'default';

        // This is the case when the local video is muted and a preferred device is connected.
        if (requestedInput.video && this.isLocalVideoMuted()) {
            // We want to avoid creating a new video track in order to prevent turning on the camera.
            requestedInput.video = false;
            APP.store.dispatch(
                updateSettings({
                    // Update the current selected camera for the device selection dialog.
                    cameraDeviceId: newDevices.videoinput
                })
            );
            delete newDevices.videoinput;

            // Removing the current video track in order to force the unmute to select the preferred device.
            logger.debug(
                '_onDeviceListChanged: Removing the current video track.'
            );

            // this.useVideoStream(null);
        }

        promises.push(
            mediaDeviceHelper
                .createLocalTracksAfterDeviceListChanged(
                    createLocalTracksF,
                    newDevices.videoinput,
                    hasDefaultMicChanged
                        ? getDefaultDeviceId(APP.store.getState(), 'audioInput')
                        : newDevices.audioinput
                )
                .then(tracks => {
                    // If audio or video muted before, or we unplugged current
                    // device and selected new one, then mute new track.
                    const muteSyncPromises = tracks.map(track => {
                        if (
                            (track.isVideoTrack() && videoWasMuted)
                            || (track.isAudioTrack() && audioWasMuted)
                        ) {
                            return track.mute();
                        }

                        return Promise.resolve();
                    });

                    return Promise.all(muteSyncPromises).then(() =>
                        Promise.all(
                            Object.keys(requestedInput).map(mediaType => {
                                if (requestedInput[mediaType]) {
                                    const useStream
                                        = mediaType === 'audio'
                                            ? this.useAudioStream.bind(this)
                                            : this.useVideoStream.bind(this);

                                    // Use the new stream or null if we failed to obtain it.
                                    return useStream(
                                        tracks.find(
                                            track =>
                                                track.getType() === mediaType
                                        ) || null
                                    ).then(() => {
                                        if (
                                            this.localAudio
                                            && hasDefaultMicChanged
                                        ) {
                                            // workaround for the default device to be shown as selected in the
                                            // settings even when the real device id was passed to gUM because of the
                                            // above mentioned chrome bug.
                                            this.localAudio._realDeviceId
                                                = this.localAudio.deviceId
                                                = 'default';
                                        }
                                        mediaType === 'audio'
                                            ? this._updateAudioDeviceId()
                                            : this._updateVideoDeviceId();
                                    });
                                }

                                return Promise.resolve();
                            })
                        )
                    );
                })
                .then(() => {
                    // Log and sync known mute state.
                    if (audioWasMuted) {
                        sendAnalytics(
                            createTrackMutedEvent(
                                'audio',
                                'device list changed'
                            )
                        );
                        logger.log('Audio mute: device list changed');
                        muteLocalAudio(true);
                    }

                    if (!this.isSharingScreen && videoWasMuted) {
                        sendAnalytics(
                            createTrackMutedEvent(
                                'video',
                                'device list changed'
                            )
                        );
                        logger.log('Video mute: device list changed');
                        muteLocalVideo(true);
                    }
                })
        );

        return Promise.all(promises).then(() => {
            APP.UI.onAvailableDevicesChanged(devices);
        });
    },

    /**
     * Determines whether or not the audio button should be enabled.
     */
    updateAudioIconEnabled() {
        const audioMediaDevices
            = APP.store.getState()['features/base/devices'].availableDevices
                .audioInput;
        const audioDeviceCount = audioMediaDevices
            ? audioMediaDevices.length
            : 0;

        // The audio functionality is considered available if there are any
        // audio devices detected or if the local audio stream already exists.
        const available = audioDeviceCount > 0 || Boolean(this.localAudio);

        APP.store.dispatch(setAudioAvailable(available));
        APP.API.notifyAudioAvailabilityChanged(available);
    },

    /**
     * Determines whether or not the video button should be enabled.
     */
    updateVideoIconEnabled() {
        const videoMediaDevices
            = APP.store.getState()['features/base/devices'].availableDevices
                .videoInput;
        const videoDeviceCount = videoMediaDevices
            ? videoMediaDevices.length
            : 0;

        // The video functionality is considered available if there are any
        // video devices detected or if there is local video stream already
        // active which could be either screensharing stream or a video track
        // created before the permissions were rejected (through browser
        // config).
        const available = videoDeviceCount > 0 || Boolean(this.localVideo);

        APP.store.dispatch(setVideoAvailable(available));
        APP.API.notifyVideoAvailabilityChanged(available);
    },

    /**
     * Disconnect from the conference and optionally request user feedback.
     *
     * @param {boolean} [requestFeedback=false] - If user feedback should be
     * requested.
     */
    async hangup(requestFeedback = false) {

        if (LocalRecordingManager.isRecordingLocally()) {
            APP.store.dispatch(stopLocalVideoRecording());
            APP.store.dispatch(showWarningNotification({
                titleKey: 'localRecording.stopping',
                descriptionKey: 'localRecording.wait'
            }, NOTIFICATION_TIMEOUT_TYPE.STICKY));

            // wait 1000ms for the recording to end and start downloading
            await new Promise(res => {
                setTimeout(res, 1000);
            });
        }

        const { partId } = APP.store.getState()['features/genericiframe'];
        const participants = APP.store.getState()['features/base/participants'];
        const participantsD = participants.filter(i => i.local === true);
        const stateMent
            = APP.store.getState()['features/genericiframe'].visible;
        const { editing, partId: participantID }
            = APP.store.getState()['features/etherpad'];
        const { timeJoined, conferenceExpired } = APP.store.getState()['features/base/conference'];

        if (conferenceExpired) {
            setTimeout(() => {
                APP.store.dispatch(updateConferenceCallEnded(true));
            }, 4000);
        } else {
            APP.store.dispatch(updateConferenceCallEnded(true));
        }


        if (stateMent && participantsD[0]?.id === partId) {
            APP.store.dispatch(sendWhiteBoardInstance(false));
        }
        if (editing && participantID === participantsD[0]?.id) {
            APP.store.dispatch(toogleEtherPad(false));
        }
        try {
            const format1 = 'YYYY-MM-DD HH:mm:ss';
            const currentDateTime = moment().utc()
                .format(format1);
            const bowser = new BrowserDetection();
            const browserName = bowser.getName();
            let accessType = 'web';
            const participant = getLocalParticipant(APP.store.getState());

            const timeEnd = new Date();
            const getHours = timeEnd.getHours();

            const difference = getHours - timeJoined.getHours();
            const getMin
                = timeEnd.getMinutes() > timeJoined.getMinutes()
                    ? timeEnd.getMinutes() - timeJoined.getMinutes()
                    : timeJoined.getMinutes() - timeEnd.getMinutes();

            // difference = difference / 60 / 60 / 1000;

            logger.log('hours1233456', timeJoined, `${difference}:${getMin}`);

            for (const i in bowserNameToJitsiName) {
                if (i !== browserName) {
                    accessType = 'app';
                }
            }

            let dataJson;

            try {

                const ClientIP = await fetchApi(
                    'https://api.ipify.org/?format=json'
                );

                // eslint-disable-next-line no-negated-condition
                if (typeof ClientIP !== 'undefined') {

                    const getData = await fetchApi(
                        `geolocation?api_key=${apiKEY}&ip_address=${ClientIP?.ip}`,
                        'get',
                        {
                            'Content-Type': 'application/json'
                        }
                    );

                    // eslint-disable-next-line max-depth
                    if (getData) {
                        dataJson = await getData;
                    }
                }
            } catch (errors) {
                logger.error('Error in fetching geolocation bros', errors);
            }

            const roomName = getRoomName();

            const { occurenceId } = APP.store.getState()['features/base/mtApi'];
            const moement = moment().seconds(0)
                .milliseconds(0)
                .format('X');

            const mesh256 = sha256(`${apiKEY}:MH:${moement}`);

            const userObject = {
                client_id: config.MH_CLIENT_ID,
                credentials: mesh256,
                ...isDomainWeborNative,
                meeting_id: roomName,
                name: participant?.name,
                occurrence_id: occurenceId,
                is_host: APP.store.getState()['features/base/jwt'].jwt ? 1 : 0,
                email_id: participant?.email,
                logout_datetime: currentDateTime,
                user_agent: browserName,
                access_type: accessType,
                ip: dataJson?.IPv4,
                geolocation: dataJson
            };

            const userJson = JSON.stringify(userObject);
            const sendUserData = await fetchApi(
                `${config.API_URL_PREFIX}${config.API_VERSION_PREFIX}meeting/save_meeting_attendance`,
                'post',
                {
                    'Content-Type': 'application/json'
                },
                userJson
            );

            if (sendUserData && sendUserData.status === 1082) {
                logger.log('User attendance sent successfully on hangup');
            }

        } catch (e) {
            logger.error('Error in sending user attendance');
        }

        APP.store.dispatch(disableReceiver());

        this._stopProxyConnection();

        APP.store.dispatch(destroyLocalTracks());
        this._localTracksInitialized = false;
        this.localVideo = null;
        this.localAudio = null;

        // Remove unnecessary event listeners from firing callbacks.
        if (this.deviceChangeListener) {
            MeetHourJS.mediaDevices.removeEventListener(
                MHMediaDevicesEvents.DEVICE_LIST_CHANGED,
                this.deviceChangeListener
            );
        }

        APP.UI.removeAllListeners();

        let requestFeedbackPromise;

        if (requestFeedback) {
            requestFeedbackPromise = APP.store
                .dispatch(maybeOpenFeedbackDialog(room))

                // false because the thank you dialog shouldn't be displayed
                .catch(() => Promise.resolve(false));
        } else {
            requestFeedbackPromise = Promise.resolve(true);
        }

        // All promises are returning Promise.resolve to make Promise.all to
        // be resolved when both Promises are finished. Otherwise Promise.all
        // will reject on first rejected Promise and we can redirect the page
        // before all operations are done.

        const leavePromise = this.leaveRoom().catch(() => Promise.resolve());

        Promise.allSettled([ requestFeedbackPromise, leavePromise ]).then(([ feedback ]) => {
            this._room = undefined;
            room = undefined;

            /**
             * Don't call {@code notifyReadyToClose} if the promotional page flag is set
             * and let the page take care of sending the message, since there will be
             * a redirect to the page anyway.
             */
            if (!interfaceConfig.SHOW_PROMOTIONAL_CLOSE_PAGE) {
                APP.API.notifyReadyToClose();
            }

            setTimeout(() => {
                APP.store.dispatch(maybeRedirectToWelcomePage(feedback.value ?? {}));
            }, 1500);
        });
    },


    /**
     * Leaves the room.
     *
     * @param {boolean} doDisconnect - Whether leaving the room should also terminate the connection.
     * @param {string} reason - reason for leaving the room.
     * @returns {Promise}
     */
    leaveRoom(doDisconnect = true, reason = '') {
        APP.store.dispatch(conferenceWillLeave(room));

        const maybeDisconnect = () => {
            if (doDisconnect) {
                return disconnect();
            }
        };

        if (room && room.isJoined()) {
            return room.leave(reason).then(() => maybeDisconnect())
                .catch(e => {
                    logger.error(e);

                    return maybeDisconnect();
                });
        }

        return maybeDisconnect();
    },

    /**
     * Leaves the room and calls MHConnection.disconnect.
     *
     * @returns {Promise}
     */
    leaveRoomAndDisconnect() {
        APP.store.dispatch(conferenceWillLeave(room));

        if (room && room.isJoined()) {
            return room.leave().then(disconnect, disconnect);
        }

        return disconnect();
    },

    /** ........
     * Changes the email for the local user
     *
     * @param email {string} the new email
     */
    changeLocalEmail(email = '') {
        const localParticipant = getLocalParticipant(APP.store.getState());

        const formattedEmail = String(email).trim();

        if (formattedEmail === localParticipant.email) {
            return;
        }

        const localId = localParticipant.id;

        APP.store.dispatch(
            participantUpdated({
                // XXX Only the local participant is allowed to update without
                // stating the MHConference instance (i.e. participant property
                // `conference` for a remote participant) because the local
                // participant is uniquely identified by the very fact that there is
                // only one local participant.

                id: localId,
                local: true,
                email: formattedEmail
            })
        );

        APP.store.dispatch(
            updateSettings({
                email: formattedEmail
            })
        );
        APP.API.notifyEmailChanged(localId, {
            email: formattedEmail
        });
        sendData(commands.EMAIL, formattedEmail);
    },

    changeLocalOrganization(organization = '') {
        const localParticipant = getLocalParticipant(APP.store.getState());

        const formattedOrganization = String(organization).trim();

        if (formattedOrganization === localParticipant.organization) {
            return;
        }

        APP.API.notifyOrganisationChnaged(localParticipant.id, {
            organization: formattedOrganization
        });

        APP.store.dispatch(
            participantOrganization(localParticipant.id, formattedOrganization)
        );

        APP.store.getState()['features/base/conference'].conference.sendCommand(ORGANIZATION_COMMAND, { value: formattedOrganization });
        sendData(ORGANIZATION_COMMAND, formattedOrganization);
    },

    changeLocalDesignation(designation = '') {
        const localParticipant = getLocalParticipant(APP.store.getState());

        const formattedDesignation = String(designation).trim();

        if (formattedDesignation === localParticipant.designation) {
            return;
        }

        APP.API.notifyDesignationChnages(localParticipant.id, {
            designation: formattedDesignation
        });

        APP.store.dispatch(
            participantDesignation(localParticipant.id, formattedDesignation)
        );

        APP.store.getState()['features/base/conference'].conference.sendCommand(DESIGNATION_COMMAND, { value: formattedDesignation });
        sendData(DESIGNATION_COMMAND, formattedDesignation);
    },

    /** ........
     * Changes the avatar url for the local user
     *
     * @param url {string} the new url
     */
    changeLocalAvatarUrl(url = '') {
        const { avatarURL, id } = getLocalParticipant(APP.store.getState());

        const formattedUrl = String(url).trim();

        if (formattedUrl === avatarURL) {
            return;
        }

        APP.store.dispatch(
            participantUpdated({
                // XXX Only the local participant is allowed to update without
                // stating the MHConference instance (i.e. participant property
                // `conference` for a remote participant) because the local
                // participant is uniquely identified by the very fact that there is
                // only one local participant.

                id,
                local: true,
                avatarURL: formattedUrl
            })
        );

        APP.store.dispatch(
            updateSettings({
                avatarURL: formattedUrl
            })
        );
        sendData(commands.AVATAR_URL, url);
    },

    /**
     * Sends a message via the data channel.
     *
     * @param {string} to - The id of the endpoint that should receive the
     * message. If "" - the message will be sent to all participants.
     * @param {Object} payload - The payload of the message.
     * @throws NetworkError or InvalidStateError or Error if the operation
     * fails.
     */
    sendEndpointMessage(to, payload) {
        room.sendEndpointMessage(to, payload);
    },

    /**
     * Adds new listener.
     *
     * @param {string} eventName - The name of the event.
     * @param {Function} listener - The listener.
     */
    addListener(eventName, listener) {
        eventEmitter.addListener(eventName, listener);
        eventEmitter.setMaxListeners(2000);
    },

    /**
     * Removes listener.
     *
     * @param {string} eventName - The name of the event that triggers the
     * listener.
     * @param {Function} listener - The listener.
     */
    removeListener(eventName, listener) {
        eventEmitter.removeListener(eventName, listener);
    },

    /** ........
     * Changes the display name for the local user
     *
     * @param nickname {string} the new display name
     */
    changeLocalDisplayName(nickname = '') {
        const formattedNickname = getNormalizedDisplayName(nickname);
        const { id, name } = getLocalParticipant(APP.store.getState());

        if (formattedNickname === name) {
            return;
        }

        APP.store.dispatch(
            participantUpdated({
                // XXX Only the local participant is allowed to update without
                // stating the MHConference instance (i.e. participant property
                // `conference` for a remote participant) because the local
                // participant is uniquely identified by the very fact that there is
                // only one local participant.

                id,
                local: true,
                name: formattedNickname
            })
        );

        APP.store.dispatch(
            updateSettings({
                displayName: formattedNickname
            })
        );
    },

    /**
     * Callback invoked by the external api create or update a direct connection
     * from the local client to an external client.
     *
     * @param {Object} event - The object containing information that should be
     * passed to the {@code ProxyConnectionService}.
     * @returns {void}
     */
    onProxyConnectionEvent(event) {
        if (!this._proxyConnection) {
            this._proxyConnection = new MeetHourJS.ProxyConnectionService({
                /**
                 * Pass the {@code MHConnection} instance which will be used
                 * to fetch TURN credentials.
                 */
                mhConnection: APP.connection,

                /**
                 * The proxy connection feature is currently tailored towards
                 * taking a proxied video stream and showing it as a local
                 * desktop screen.
                 */
                convertVideoToDesktop: true,

                /**
                 * Callback invoked when the connection has been closed
                 * automatically. Triggers cleanup of screensharing if active.
                 *
                 * @returns {void}
                 */
                onConnectionClosed: () => {
                    if (this._untoggleScreenSharing) {
                        this._untoggleScreenSharing();
                    }
                },

                /**
                 * Callback invoked to pass messages from the local client back
                 * out to the external client.
                 *
                 * @param {string} peerJid - The jid of the intended recipient
                 * of the message.
                 * @param {Object} data - The message that should be sent. For
                 * screensharing this is an iq.
                 * @returns {void}
                 */
                onSendMessage: (peerJid, data) =>
                    APP.API.sendProxyConnectionEvent({
                        data,
                        to: peerJid
                    }),

                /**
                 * Callback invoked when the remote peer of the proxy connection
                 * has provided a video stream, intended to be used as a local
                 * desktop stream.
                 *
                 * @param {MHLocalTrack} remoteProxyStream - The media
                 * stream to use as a local desktop stream.
                 * @returns {void}
                 */
                onRemoteStream: desktopStream => {
                    if (desktopStream.videoType !== 'desktop') {
                        logger.warn('Received a non-desktop stream to proxy.');
                        desktopStream.dispose();

                        return;
                    }

                    this.toggleScreenSharing(undefined, { desktopStream });
                }
            });
        }

        this._proxyConnection.processMessage(event);
    },

    /**
     * Sets the video muted status.
     *
     * @param {boolean} muted - New muted status.
     */
    setVideoMuteStatus(muted) {
        APP.UI.setVideoMuted(this.getMyUserId());
        APP.API.notifyVideoMutedStatusChanged(muted);
    },

    /**
     * Sets the audio muted status.
     *
     * @param {boolean} muted - New muted status.
     */
    setAudioMuteStatus(muted) {
        APP.UI.setAudioMuted(this.getMyUserId(), muted);
        APP.API.notifyAudioMutedStatusChanged(muted);
    },

    /**
     * Dispatches the passed in feedback for submission. The submitted score
     * should be a number inclusively between 1 through 5, or -1 for no score.
     *
     * @param {number} score - A number between 1 and 5 (inclusive) or -1 for no
     * score.
     * @param {string} message - An optional message to attach to the feedback
     * in addition to the score.
     * @returns {void}
     */
    submitFeedback(score = -1, message = '') {
        if (score === -1 || (score >= 1 && score <= 5)) {
            APP.store.dispatch(submitFeedback(score, message, room));
        }
    },

    /**
     * Terminates any proxy screensharing connection that is active.
     *
     * @private
     * @returns {void}
     */
    _stopProxyConnection() {
        if (this._proxyConnection) {
            this._proxyConnection.stop();
        }

        this._proxyConnection = null;
    }
};
