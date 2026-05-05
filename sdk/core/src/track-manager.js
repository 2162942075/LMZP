export class TrackManager {
  #tracks = [];

  setTracks(tracks = []) {
    this.#tracks = tracks.map((track) => ({ ...track }));
  }

  getTracks() {
    return this.#tracks.map((track) => ({ ...track }));
  }

  getSelectedTrackIds() {
    return this.#tracks.filter((track) => track.selected).map((track) => track.id);
  }

  selectTrack(trackId) {
    const selected = this.#tracks.find((track) => track.id === trackId);
    if (!selected) {
      return false;
    }

    this.#tracks = this.#tracks.map((track) => {
      if (track.type !== selected.type) return track;
      return { ...track, selected: track.id === trackId };
    });
    return true;
  }

  hasTrack(trackId) {
    return this.#tracks.some((track) => track.id === trackId);
  }

  clear() {
    this.#tracks = [];
  }

  getSelectedByType(type) {
    return this.#tracks.find((track) => track.type === type && track.selected) ?? null;
  }
}
