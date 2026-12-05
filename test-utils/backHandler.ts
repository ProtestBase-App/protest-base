import { BackHandler } from 'react-native';

export function spyOnBackHandler() {
  const listeners: Parameters<typeof BackHandler.addEventListener>[1][] = [];

  const spy = jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, listener) => {
    listeners.push(listener);
    return {
      remove: () => {
        const index = listeners.indexOf(listener);
        if (index >= 0) listeners.splice(index, 1);
      },
    };
  });

  return {
    pressBack: () =>
      [...listeners]
        .reverse()
        .some((listener) => listener({ type: 'hardwareBackPress', timeStamp: 0 }) === true),
    restore: () => spy.mockRestore(),
  };
}
